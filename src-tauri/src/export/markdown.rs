use chrono::Local;

use crate::commands::ScanSession;
use crate::export::human_bytes;
use crate::models::{RiskLevel, ScoredItem};

/// Analiz sonuçlarını paylaşılabilir, yapılandırılmış Markdown (`.md`) raporuna dönüştürür.
pub fn render_markdown(session: &ScanSession) -> String {
    let now = Local::now().format("%Y-%m-%d %H:%M:%S");
    let safe_bytes: u64 = session
        .phase1_items
        .iter()
        .chain(session.phase2_items.iter())
        .filter(|i| i.risk_level == RiskLevel::Guvenli)
        .map(|i| i.size_bytes)
        .sum();
    let review_bytes: u64 = session
        .phase1_items
        .iter()
        .chain(session.phase2_items.iter())
        .filter(|i| i.risk_level == RiskLevel::Incele)
        .map(|i| i.size_bytes)
        .sum();
    let dup_wasted: u64 = session.duplicates.iter().map(|d| d.wasted_bytes).sum();

    let mut out = String::with_capacity(8192);
    out.push_str("# DiskRadar AI — Analiz Raporu\n\n");
    out.push_str(&format!("- **Tarih:** {now}\n"));
    out.push_str(&format!("- **Hedef:** `{}`\n", session.target_path));
    out.push_str(&format!(
        "- **Taranan Toplam:** {} ({} dosya, {} klasör, {} katlanmış klasör)\n",
        human_bytes(session.tree.total_bytes),
        session.tree.total_files,
        session.tree.total_dirs,
        session.fold.folded_dir_count
    ));
    out.push_str(&format!(
        "- **GÜVENLİ Kurtarılabilir Alan:** {}\n",
        human_bytes(safe_bytes)
    ));
    out.push_str(&format!(
        "- **İNCELE Potansiyel Alan:** {}\n",
        human_bytes(review_bytes)
    ));
    out.push_str(&format!(
        "- **SHA-256 Kopya Kazancı:** {} ({} grup)\n",
        human_bytes(dup_wasted),
        session.duplicates.len()
    ));
    out.push_str(&format!(
        "- **Token Tasarrufu:** ~{} token yerel ön eleme/önbellek ile korundu\n\n",
        session.token_stats.tokens_saved_locally
    ));

    out.push_str("## Faz 1 — Büyük Dosyalar ve Katlanmış Klasörler\n\n");
    append_items_table(&mut out, &session.phase1_items);

    if !session.phase2_items.is_empty() {
        out.push_str("\n## Faz 2 — Küçükler ve Sinsi Artıklar\n\n");
        append_items_table(&mut out, &session.phase2_items);
    }

    if !session.duplicates.is_empty() {
        out.push_str("\n## Birebir Kopya Dosyalar (SHA-256)\n\n");
        for (idx, group) in session.duplicates.iter().enumerate() {
            out.push_str(&format!(
                "### Grup {} — {} kopya (Tekil: {}, Kazanç: {})\n",
                idx + 1,
                group.paths.len(),
                human_bytes(group.file_size),
                human_bytes(group.wasted_bytes)
            ));
            out.push_str(&format!("- `SHA-256`: `{}`\n", group.sha256));
            for p in &group.paths {
                out.push_str(&format!("  - `{p}`\n"));
            }
            out.push('\n');
        }
    }

    out
}

fn append_items_table(out: &mut String, items: &[ScoredItem]) {
    if items.is_empty() {
        out.push_str("_Bu fazda listelenecek öğe bulunamadı._\n");
        return;
    }
    out.push_str("| Öncelik | Risk | Boyut | Yaş (Gün) | Kategori | Yol | Gerekçe & Kontrol İpucu |\n");
    out.push_str("| :---: | :---: | :---: | :---: | :--- | :--- | :--- |\n");
    for item in items {
        let risk = match item.risk_level {
            RiskLevel::Guvenli => "GÜVENLİ",
            RiskLevel::Incele => "İNCELE",
            RiskLevel::Dokunma => "DOKUNMA",
        };
        let path_escaped = item.path.replace('|', "\\|");
        let reason_escaped = item.reason_tr.replace('|', "\\|");
        let tip_escaped = item.check_tip_tr.replace('|', "\\|");
        out.push_str(&format!(
            "| **{}** | `{}` | {} | {} | {} | `{}` | {} — _İpucu: {}_ |\n",
            item.priority_score,
            risk,
            human_bytes(item.size_bytes),
            item.age_days,
            item.category,
            path_escaped,
            reason_escaped,
            tip_escaped
        ));
    }
}
