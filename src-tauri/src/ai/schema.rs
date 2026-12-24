use serde_json::{json, Value};

/// Gemini API Structured JSON Output şeması.
/// Tüm Gemini sürümleriyle (2.0, 2.5, 3.x) tam uyumlu yalın OpenAPI alt kümesi.
pub fn response_json_schema() -> Value {
    json!({
        "type": "OBJECT",
        "properties": {
            "items": {
                "type": "ARRAY",
                "items": {
                    "type": "OBJECT",
                    "properties": {
                        "id": { "type": "INTEGER" },
                        "risk_level": {
                            "type": "STRING",
                            "enum": ["GÜVENLİ", "İNCELE", "DOKUNMA"]
                        },
                        "importance_score": { "type": "INTEGER" },
                        "category": { "type": "STRING" },
                        "reason_tr": { "type": "STRING" },
                        "check_tip_tr": { "type": "STRING" }
                    },
                    "required": [
                        "id",
                        "risk_level",
                        "importance_score",
                        "category",
                        "reason_tr",
                        "check_tip_tr"
                    ]
                }
            }
        },
        "required": ["items"]
    })
}
