use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

use reqwest::StatusCode;
use serde::Deserialize;
use serde_json::json;

use crate::ai::fallback::score_locally;
use crate::ai::schema::response_json_schema;
use crate::ai::token_optimizer::{build_compact_batch_prompt, estimate_tokens};
use crate::models::{
    AiAssessment, AnalysisPhase, AnalysisSource, AppError, CandidateItem, GeminiModelInfo,
    RiskLevel, TokenStats,
};

const GEMINI_API_BASE: &str = "https://generativelanguage.googleapis.com/v1beta/models";
const MAX_RETRIES: u32 = 2;

#[derive(Debug, Deserialize)]
struct GeminiApiResponse {
    candidates: Option<Vec<GeminiCandidate>>,
}

#[derive(Debug, Deserialize)]
struct GeminiCandidate {
    content: Option<GeminiContent>,
}

#[derive(Debug, Deserialize)]
struct GeminiContent {
    parts: Option<Vec<GeminiPart>>,
}

#[derive(Debug, Deserialize)]
struct GeminiPart {
    text: Option<String>,
    #[serde(default)]
    thought: bool,
}

#[derive(Debug, Deserialize)]
struct StructuredBatchOutput {
    items: Vec<RawAiItem>,
}

#[derive(Debug, Deserialize)]
struct RawAiItem {
    id: u32,
    risk_level: String,
    #[serde(default = "default_importance")]
    importance_score: i64,
    #[serde(default)]
    category: String,
    #[serde(default)]
    reason_tr: String,
    #[serde(default)]
    check_tip_tr: String,
}

fn default_importance() -> i64 {
    5
}

fn parse_risk_level(raw: &str) -> RiskLevel {
    let norm = raw.trim().to_uppercase();
    if norm.contains("GÜVEN") || norm.contains("GUVEN") || norm.contains("SAFE") {
        RiskLevel::Guvenli
    } else if norm.contains("DOKUN") || norm.contains("KEEP") {
        RiskLevel::Dokunma
    } else {
        RiskLevel::Incele
    }
}

#[derive(Debug, Deserialize)]
struct GeminiModelsListResponse {
    models: Option<Vec<GeminiModelRaw>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GeminiModelRaw {
    name: String,
    display_name: Option<String>,
    supported_generation_methods: Option<Vec<String>>,
}

#[derive(Clone)]
pub struct GeminiClient {
    http: reqwest::Client,
}

impl GeminiClient {
    pub fn new() -> Result<Self, AppError> {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(60))
            .build()
            .map_err(|e| AppError::Ai(format!("HTTP istemcisi başlatılamadı: {e}")))?;
        Ok(Self { http })
    }

    /// API anahtarını doğrular ve bu anahtarla erişilebilir `generateContent` destekli
    /// Gemini modellerini doğrudan API'den çeker.
    pub async fn fetch_available_models(
        &self,
        api_key: &str,
    ) -> Result<Vec<GeminiModelInfo>, AppError> {
        let url = format!("{GEMINI_API_BASE}?pageSize=100");
        let resp = self
            .http
            .get(&url)
            .header("x-goog-api-key", api_key)
            .send()
            .await
            .map_err(|e| AppError::Ai(format!("Bağlantı hatası: {e}")))?;

        if !resp.status().is_success() {
            let status = resp.status();
            if status == StatusCode::UNAUTHORIZED
                || status == StatusCode::FORBIDDEN
                || status == StatusCode::BAD_REQUEST
            {
                return Err(AppError::Ai(
                    "API anahtarı geçersiz veya yetkisiz.".to_string(),
                ));
            }
            return Err(AppError::Ai(format!("API hatası ({status})")));
        }

        let parsed: GeminiModelsListResponse = resp
            .json()
            .await
            .map_err(|e| AppError::Ai(format!("Model listesi okunamadı: {e}")))?;

        let mut models: Vec<GeminiModelInfo> = parsed
            .models
            .unwrap_or_default()
            .into_iter()
            .filter(|m| {
                let supports_gen = m
                    .supported_generation_methods
                    .as_deref()
                    .unwrap_or(&[])
                    .iter()
                    .any(|method| method == "generateContent");
                let id = m.name.strip_prefix("models/").unwrap_or(&m.name);
                let lower = id.to_ascii_lowercase();
                supports_gen
                    && lower.starts_with("gemini")
                    && !lower.contains("embedding")
                    && !lower.contains("image")
                    && !lower.contains("tts")
                    && !lower.contains("audio")
                    && !lower.contains("robotics")
                    && !lower.contains("computer-use")
            })
            .map(|m| {
                let id = m
                    .name
                    .strip_prefix("models/")
                    .unwrap_or(&m.name)
                    .to_string();
                let display_name = m.display_name.unwrap_or_else(|| id.clone());
                GeminiModelInfo { id, display_name }
            })
            .collect();

        // En güncel ve yüksek ücretsiz kotalı Flash-Lite / Flash modellerini en üste sırala
        models.sort_by(|a, b| {
            let rank = |id: &str| -> u8 {
                let l = id.to_ascii_lowercase();
                if l == "gemini-3.5-flash-lite" {
                    0
                } else if l.contains("3.5") && l.contains("flash") {
                    1
                } else if l.contains("flash-lite") && !l.contains("2.0") && !l.contains("2.5") {
                    2
                } else if l.contains("flash") && !l.contains("2.0") && !l.contains("2.5") {
                    3
                } else if l.contains("flash-lite") {
                    4
                } else if l.contains("flash") {
                    5
                } else {
                    6
                }
            };
            rank(&a.id).cmp(&rank(&b.id)).then_with(|| b.id.cmp(&a.id))
        });
        if models.is_empty() {
            return Err(AppError::Ai(
                "Bu API anahtarıyla kullanılabilir Gemini modeli bulunamadı.".to_string(),
            ));
        }

        Ok(models)
    }

    /// Ayarlar ekranından hızlı bağlantı ve model doğrulama testi.
    pub async fn test_connection(&self, api_key: &str, model: &str) -> Result<String, AppError> {
        let url = format!("{GEMINI_API_BASE}/{model}:generateContent");
        let body = json!({
            "contents": [{ "parts": [{ "text": "Sadece OK yaz." }] }],
            "generationConfig": { "maxOutputTokens": 8 }
        });

        let resp = self
            .http
            .post(&url)
            .header("x-goog-api-key", api_key)
            .json(&body)
            .send()
            .await
            .map_err(|e| AppError::Ai(format!("Bağlantı hatası: {e}")))?;

        if resp.status().is_success() {
            Ok(format!("Bağlantı başarılı ({model})"))
        } else {
            let status = resp.status();
            let text = resp.text().await.unwrap_or_default();
            Err(AppError::Ai(format!(
                "API hatası ({status}): {}",
                text.chars().take(180).collect::<String>()
            )))
        }
    }

    /// 25–35 öğelik tek bir paketi Structured JSON Output ile analiz eder.
    /// `HTTP 429` / `5xx` durumlarında exponential backoff + `Retry-After` uygular;
    /// erişilemezse paket bazlı yerel yedek puanlamaya düşer.
    #[allow(clippy::too_many_arguments)]
    pub async fn analyze_batch(
        &self,
        api_key: &str,
        model: &str,
        thinking_level: &str,
        phase: AnalysisPhase,
        batch: &[CandidateItem],
        cancel_flag: &Arc<AtomicBool>,
        stats: &mut TokenStats,
    ) -> Result<Vec<AiAssessment>, AppError> {
        if batch.is_empty() {
            return Ok(Vec::new());
        }

        let prompt = build_compact_batch_prompt(batch);
        let est_in = estimate_tokens(&prompt);
        // Tek büyük JSON yanıtında yüzlerce öğe + thinking kesilmeden dönebilsin
        let max_output_tokens: u32 = 32768;

        // Kullanıcının seçtiği thinking seviyesini koru
        let effective_thinking = match (phase, thinking_level) {
            (AnalysisPhase::Phase2, _) => "low",
            (_, lvl) => lvl,
        };

        let mut include_thinking = !effective_thinking.is_empty() && effective_thinking != "off";
        let mut active_model = model.to_string();
        let mut tried_lite_fallback = false;
        let mut backoff_secs = 2u64;

        for attempt in 0..=MAX_RETRIES {
            if cancel_flag.load(Ordering::Relaxed) {
                return Err(AppError::Cancelled);
            }

            let url = format!("{GEMINI_API_BASE}/{active_model}:generateContent");
            let mut generation_config = json!({
                "responseMimeType": "application/json",
                "responseSchema": response_json_schema(),
                "temperature": 0.1,
                "maxOutputTokens": max_output_tokens
            });

            if include_thinking {
                generation_config["thinkingConfig"] = json!({
                    "thinkingLevel": effective_thinking
                });
            }

            let payload = json!({
                "contents": [{ "parts": [{ "text": prompt }] }],
                "generationConfig": generation_config
            });

            let response = self
                .http
                .post(&url)
                .header("x-goog-api-key", api_key)
                .json(&payload)
                .send()
                .await;

            match response {
                Ok(resp) if resp.status().is_success() => {
                    let parsed: Result<GeminiApiResponse, _> = resp.json().await;
                    if let Ok(api_resp) = parsed {
                        if let Some(raw_text) = extract_response_text(&api_resp) {
                            let cleaned = strip_json_fences(&raw_text);
                            match serde_json::from_str::<StructuredBatchOutput>(cleaned) {
                                Ok(structured) if !structured.items.is_empty() => {
                                    stats.estimated_input_tokens += est_in;
                                    stats.estimated_output_tokens += estimate_tokens(cleaned);
                                    stats.last_ai_error = None;
                                    return Ok(reconcile_batch(batch, structured.items, stats));
                                }
                                Ok(_) => {
                                    stats.last_ai_error =
                                        Some(format!("Model boş yanıt döndü ({active_model})."));
                                }
                                Err(e) => {
                                    stats.last_ai_error = Some(format!(
                                        "AI JSON yanıtı okunamadı ({active_model}): {e}"
                                    ));
                                }
                            }
                        } else {
                            stats.last_ai_error =
                                Some(format!("AI yanıtında metin bulunamadı ({active_model})."));
                        }
                    }
                    break;
                }
                Ok(resp) if resp.status() == StatusCode::BAD_REQUEST && include_thinking => {
                    include_thinking = false;
                    continue;
                }
                Ok(resp)
                    if resp.status() == StatusCode::TOO_MANY_REQUESTS
                        || resp.status().is_server_error()
                        || resp.status() == StatusCode::NOT_FOUND =>
                {
                    let status = resp.status();
                    // Birincil (kullanıcının seçtiği) model 429/404/5xx verirse ikincil olarak
                    // gemini-3.5-flash-lite modeline otomatik geç
                    if !tried_lite_fallback && active_model != "gemini-3.5-flash-lite" {
                        tried_lite_fallback = true;
                        active_model = "gemini-3.5-flash-lite".to_string();
                        include_thinking = false;
                        sleep_cancellable(Duration::from_secs(1), cancel_flag).await?;
                        continue;
                    }
                    if attempt == MAX_RETRIES {
                        stats.last_ai_error = Some(format!(
                            "Gemini ücretsiz kota sınırına ulaşıldı ({status}); Ayarlar'dan Flash-Lite modelini seçip biraz bekleyerek tekrar deneyebilirsiniz."
                        ));
                        break;
                    }
                    let wait_secs = resp
                        .headers()
                        .get("retry-after")
                        .and_then(|h| h.to_str().ok())
                        .and_then(|s| s.parse::<u64>().ok())
                        .unwrap_or(backoff_secs)
                        .min(12);
                    sleep_cancellable(Duration::from_secs(wait_secs), cancel_flag).await?;
                    backoff_secs = (backoff_secs * 2).min(10);
                }
                Ok(resp) => {
                    let status = resp.status();
                    let body = resp.text().await.unwrap_or_default();
                    let short = body.chars().take(160).collect::<String>();
                    stats.last_ai_error = Some(format!(
                        "Gemini API hatası ({active_model}, {status}): {short}"
                    ));
                    break;
                }
                Err(e) => {
                    if attempt == MAX_RETRIES {
                        stats.last_ai_error =
                            Some(format!("Gemini bağlantı hatası ({active_model}): {e}"));
                        break;
                    }
                    sleep_cancellable(Duration::from_secs(backoff_secs), cancel_flag).await?;
                    backoff_secs = (backoff_secs * 2).min(6);
                }
            }
        }

        // Paket başarısız olduysa kesinti yerine yerel yedek puanlama
        let mut fallback_items = Vec::with_capacity(batch.len());
        for item in batch {
            stats.items_fallback += 1;
            fallback_items.push(score_locally(item));
        }
        Ok(fallback_items)
    }
}

/// Thinking modellerinde `parts[0]` düşünme metni (`thought: true`) olabilir.
/// Her zaman düşünme olmayan asıl JSON metin parçasını seçer.
fn extract_response_text(resp: &GeminiApiResponse) -> Option<String> {
    let parts = resp
        .candidates
        .as_ref()?
        .first()?
        .content
        .as_ref()?
        .parts
        .as_ref()?;

    // 1) Öncelik: thought == false ve JSON nesnesi gibi görünen parça
    if let Some(text) = parts
        .iter()
        .filter(|p| !p.thought)
        .filter_map(|p| p.text.as_deref())
        .find(|t| strip_json_fences(t).starts_with('{'))
    {
        return Some(text.to_string());
    }

    // 2) Fallback: thought == false olan son metin parçası
    parts
        .iter()
        .rev()
        .filter(|p| !p.thought)
        .find_map(|p| p.text.clone())
}

fn strip_json_fences(raw: &str) -> &str {
    let trimmed = raw.trim();
    let without_start = trimmed
        .strip_prefix("```json")
        .or_else(|| trimmed.strip_prefix("```"))
        .unwrap_or(trimmed)
        .trim_start();
    without_start
        .strip_suffix("```")
        .unwrap_or(without_start)
        .trim()
}

fn reconcile_batch(
    batch: &[CandidateItem],
    raw_items: Vec<RawAiItem>,
    stats: &mut TokenStats,
) -> Vec<AiAssessment> {
    let mut by_id: HashMap<u32, RawAiItem> = raw_items.into_iter().map(|i| (i.id, i)).collect();
    let mut results = Vec::with_capacity(batch.len());

    for item in batch {
        if let Some(ai) = by_id.remove(&item.id) {
            stats.items_sent_to_ai += 1;
            let category = if ai.category.trim().is_empty() {
                "Diğer".to_string()
            } else {
                ai.category.trim().to_string()
            };
            results.push(AiAssessment {
                id: item.id,
                risk_level: parse_risk_level(&ai.risk_level),
                importance_score: ai.importance_score.clamp(1, 10) as u8,
                category,
                reason_tr: ai.reason_tr.trim().to_string(),
                check_tip_tr: ai.check_tip_tr.trim().to_string(),
                source: AnalysisSource::GeminiAi,
            });
        } else {
            stats.items_fallback += 1;
            results.push(score_locally(item));
        }
    }

    results
}

async fn sleep_cancellable(
    duration: Duration,
    cancel_flag: &Arc<AtomicBool>,
) -> Result<(), AppError> {
    let step = Duration::from_millis(150);
    let mut remaining = duration;
    while !remaining.is_zero() {
        if cancel_flag.load(Ordering::Relaxed) {
            return Err(AppError::Cancelled);
        }
        let chunk = remaining.min(step);
        tokio::time::sleep(chunk).await;
        remaining = remaining.saturating_sub(chunk);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn skips_thought_part_and_extracts_json_payload() {
        let resp = GeminiApiResponse {
            candidates: Some(vec![GeminiCandidate {
                content: Some(GeminiContent {
                    parts: Some(vec![
                        GeminiPart {
                            text: Some("Let me analyze these files...".to_string()),
                            thought: true,
                        },
                        GeminiPart {
                            text: Some(r#"{"items":[]}"#.to_string()),
                            thought: false,
                        },
                    ]),
                }),
            }]),
        };

        let extracted = extract_response_text(&resp).expect("json text");
        assert_eq!(extracted, r#"{"items":[]}"#);
    }
}
