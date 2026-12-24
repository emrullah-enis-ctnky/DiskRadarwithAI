use chrono::Local;

use crate::commands::ScanSession;
use crate::export::human_bytes;
use crate::models::{RiskLevel, ScoredItem};

/// Harici CDN, font veya script bağımlılığı olmayan, karanlık temalı ve
/// dahili arama/risk filtreli çevrimdışı tek dosya HTML (`.html`) raporu üretir.
pub fn render_offline_html(session: &ScanSession) -> String {
    let now = Local::now().format("%Y-%m-%d %H:%M:%S");
    let all_items: Vec<&ScoredItem> = session
        .phase1_items
        .iter()
        .chain(session.phase2_items.iter())
        .collect();

    let safe_bytes: u64 = all_items
        .iter()
        .filter(|i| i.risk_level == RiskLevel::Guvenli)
        .map(|i| i.size_bytes)
        .sum();
    let review_bytes: u64 = all_items
        .iter()
        .filter(|i| i.risk_level == RiskLevel::Incele)
        .map(|i| i.size_bytes)
        .sum();
    let dup_wasted: u64 = session.duplicates.iter().map(|d| d.wasted_bytes).sum();

    let mut rows_html = String::with_capacity(all_items.len() * 256);
    for item in &all_items {
        let (risk_label, risk_cls) = match item.risk_level {
            RiskLevel::Guvenli => ("GÜVENLİ", "safe"),
            RiskLevel::Incele => ("İNCELE", "review"),
            RiskLevel::Dokunma => ("DOKUNMA", "keep"),
        };
        rows_html.push_str(&format!(
            "<tr data-risk=\"{risk_label}\">\
                <td><strong>{}</strong></td>\
                <td><span class=\"pill {risk_cls}\">{risk_label}</span></td>\
                <td class=\"mono\">{}</td>\
                <td>{} gün</td>\
                <td>{}</td>\
                <td><div class=\"mono path\">{}</div><div class=\"sub\">{} — <em>{}</em></div></td>\
            </tr>\n",
            item.priority_score,
            human_bytes(item.size_bytes),
            item.age_days,
            escape_html(&item.category),
            escape_html(&item.path),
            escape_html(&item.reason_tr),
            escape_html(&item.check_tip_tr),
        ));
    }

    let mut dup_html = String::new();
    if !session.duplicates.is_empty() {
        dup_html.push_str("<h2>Birebir Kopya Dosyalar (SHA-256)</h2>");
        for group in &session.duplicates {
            dup_html.push_str(&format!(
                "<div class=\"dup-card\"><div><strong>{} kopya</strong> · Tekil: {} · <span style=\"color:#4ade80\">Kazanç: {}</span></div><div class=\"mono sub\">SHA-256: {}</div><ul>",
                group.paths.len(),
                human_bytes(group.file_size),
                human_bytes(group.wasted_bytes),
                escape_html(&group.sha256)
            ));
            for p in &group.paths {
                dup_html.push_str(&format!("<li class=\"mono\">{}</li>", escape_html(p)));
            }
            dup_html.push_str("</ul></div>");
        }
    }

    format!(
        r#"<!doctype html>
<html lang="tr">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>DiskRadar AI — Çevrimdışı Rapor</title>
<style>
  :root {{ --bg:#090d16; --surf:#101726; --elev:#172033; --bdr:#233049; --txt:#f1f5f9; --mut:#94a3b8; }}
  * {{ box-sizing:border-box; margin:0; padding:0; }}
  body {{ background:var(--bg); color:var(--txt); font-family:system-ui,-apple-system,sans-serif; padding:24px; line-height:1.45; }}
  .wrap {{ max-width:1280px; margin:0 auto; display:flex; flex-direction:column; gap:18px; }}
  .kpis {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:12px; }}
  .kpi,.card,.dup-card {{ background:var(--surf); border:1px solid var(--bdr); border-radius:12px; padding:16px; }}
  .kpi .lbl {{ font-size:12px; color:var(--mut); }}
  .kpi .val {{ font-size:22px; font-weight:700; margin-top:4px; }}
  .controls {{ display:flex; gap:10px; flex-wrap:wrap; margin-bottom:12px; }}
  input,select {{ background:var(--elev); color:var(--txt); border:1px solid var(--bdr); border-radius:8px; padding:8px 12px; font-size:13px; }}
  table {{ width:100%; border-collapse:collapse; font-size:13px; }}
  th,td {{ padding:10px 12px; text-align:left; border-bottom:1px solid var(--bdr); vertical-align:top; }}
  th {{ background:var(--elev); color:var(--mut); }}
  .mono {{ font-family:ui-monospace,SFMono-Regular,Consolas,monospace; font-size:12px; }}
  .path {{ word-break:break-all; }}
  .sub {{ font-size:12px; color:var(--mut); margin-top:3px; }}
  .pill {{ display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700; }}
  .safe {{ background:rgba(34,197,94,.16); color:#4ade80; }}
  .review {{ background:rgba(245,158,11,.16); color:#fbbf24; }}
  .keep {{ background:rgba(239,68,68,.16); color:#f87171; }}
  .dup-card ul {{ margin:8px 0 0 18px; }}
</style>
</head>
<body>
<div class="wrap">
  <div>
    <h1>DiskRadar AI — Çevrimdışı Analiz Raporu</h1>
    <p class="sub">Tarih: {now} · Hedef: <span class="mono">{target}</span> · Salt Okunur Rapor</p>
  </div>
  <div class="kpis">
    <div class="kpi"><div class="lbl">Taranan Toplam</div><div class="val">{total}</div></div>
    <div class="kpi"><div class="lbl">GÜVENLİ Kurtarılabilir</div><div class="val" style="color:#4ade80">{safe}</div></div>
    <div class="kpi"><div class="lbl">İNCELE Potansiyel</div><div class="val" style="color:#fbbf24">{review}</div></div>
    <div class="kpi"><div class="lbl">SHA-256 Kopya Kazancı</div><div class="val" style="color:#22d3ee">{dup}</div></div>
  </div>
  <div class="card">
    <div class="controls">
      <input id="q" type="text" placeholder="Yol, kategori veya gerekçe ara..." style="flex:1;min-width:220px" />
      <select id="risk">
        <option value="ALL">Tüm Riskler</option>
        <option value="GÜVENLİ">GÜVENLİ</option>
        <option value="İNCELE">İNCELE</option>
        <option value="DOKUNMA">DOKUNMA</option>
      </select>
    </div>
    <div style="overflow-x:auto">
      <table>
        <thead><tr><th>Öncelik</th><th>Risk</th><th>Boyut</th><th>Yaş</th><th>Kategori</th><th>Yol &amp; Gerekçe</th></tr></thead>
        <tbody id="rows">{rows}</tbody>
      </table>
    </div>
  </div>
  {dups}
</div>
<script>
  const q=document.getElementById('q'),r=document.getElementById('risk'),rows=Array.from(document.querySelectorAll('#rows tr'));
  function filter(){{const s=q.value.toLowerCase(),rv=r.value;rows.forEach(tr=>{{const okRisk=rv==='ALL'||tr.dataset.risk===rv;const okText=!s||tr.textContent.toLowerCase().includes(s);tr.style.display=okRisk&&okText?'':'none';}});}}
  q.addEventListener('input',filter);r.addEventListener('change',filter);
</script>
</body>
</html>"#,
        now = now,
        target = escape_html(&session.target_path),
        total = human_bytes(session.tree.total_bytes),
        safe = human_bytes(safe_bytes),
        review = human_bytes(review_bytes),
        dup = human_bytes(dup_wasted),
        rows = rows_html,
        dups = dup_html
    )
}

fn escape_html(input: &str) -> String {
    input
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}
