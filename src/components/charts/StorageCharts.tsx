import type { ScoredItem, TokenStats } from "../../types";
import { formatBytes } from "../../utils/format";

interface StorageChartsProps {
  items: ScoredItem[];
  tokenStats: TokenStats;
}

export function StorageCharts({ items, tokenStats }: StorageChartsProps) {
  // Kategori dağılımı (top 6)
  const catMap = new Map<string, number>();
  let safeBytes = 0;
  let reviewBytes = 0;
  let keepBytes = 0;

  for (const item of items) {
    catMap.set(item.category, (catMap.get(item.category) ?? 0) + item.sizeBytes);
    if (item.riskLevel === "GÜVENLİ") safeBytes += item.sizeBytes;
    else if (item.riskLevel === "İNCELE") reviewBytes += item.sizeBytes;
    else keepBytes += item.sizeBytes;
  }

  const categories = Array.from(catMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const maxCatBytes = categories[0]?.[1] ?? 1;
  const totalRiskBytes = Math.max(1, safeBytes + reviewBytes + keepBytes);

  const spentTokens =
    tokenStats.estimatedInputTokens + tokenStats.estimatedOutputTokens;
  const totalPotentialTokens = Math.max(
    1,
    spentTokens + tokenStats.tokensSavedLocally,
  );
  const savingsPct = Math.round(
    (tokenStats.tokensSavedLocally / totalPotentialTokens) * 100,
  );

  return (
    <div className="charts-grid">
      <div className="card">
        <h3 style={{ fontSize: "14px", marginBottom: "12px" }}>
          Kategori Dağılımı (En Büyük 6)
        </h3>
        {categories.length === 0 ? (
          <p style={{ fontSize: "13px", color: "var(--text-muted)" }}>Veri yok.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "9px" }}>
            {categories.map(([cat, bytes]) => {
              const pct = Math.max(4, (bytes / maxCatBytes) * 100);
              return (
                <div key={cat}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: "12px",
                      marginBottom: "3px",
                    }}
                  >
                    <span>{cat}</span>
                    <span className="mono" style={{ color: "var(--text-secondary)" }}>
                      {formatBytes(bytes)}
                    </span>
                  </div>
                  <div className="progress-track" style={{ margin: 0, height: "6px" }}>
                    <div
                      className="progress-fill"
                      style={{ width: `${pct}%`, background: "var(--accent-cyan)" }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card">
        <h3 style={{ fontSize: "14px", marginBottom: "12px" }}>
          Risk Seviyesi Alan Kırılımı
        </h3>
        <div
          style={{
            display: "flex",
            height: "14px",
            borderRadius: "999px",
            overflow: "hidden",
            background: "#0b1220",
            marginBottom: "14px",
          }}
        >
          <div
            style={{
              width: `${(safeBytes / totalRiskBytes) * 100}%`,
              background: "var(--accent-green)",
            }}
          />
          <div
            style={{
              width: `${(reviewBytes / totalRiskBytes) * 100}%`,
              background: "var(--accent-amber)",
            }}
          />
          <div
            style={{
              width: `${(keepBytes / totalRiskBytes) * 100}%`,
              background: "var(--accent-red)",
            }}
          />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "13px" }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "#4ade80" }}>● GÜVENLİ</span>
            <span className="mono">{formatBytes(safeBytes)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "#fbbf24" }}>● İNCELE</span>
            <span className="mono">{formatBytes(reviewBytes)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "#f87171" }}>● DOKUNMA</span>
            <span className="mono">{formatBytes(keepBytes)}</span>
          </div>
        </div>
      </div>

      <div className="card">
        <h3 style={{ fontSize: "14px", marginBottom: "12px" }}>
          Token Optimizasyonu & Kota Tasarrufu
        </h3>
        <div style={{ fontSize: "26px", fontWeight: 700, color: "var(--accent-purple)" }}>
          %{savingsPct} Tasarruf
        </div>
        <p style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
          Yerel ön eleme & önbellek ile ~{tokenStats.tokensSavedLocally.toLocaleString("tr-TR")} token korundu.
        </p>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "8px",
            marginTop: "12px",
            fontSize: "12px",
            color: "var(--text-secondary)",
          }}
        >
          <div>0-Token Yerel: <strong>{tokenStats.itemsPreclassified}</strong></div>
          <div>Önbellek: <strong>{tokenStats.itemsCached}</strong></div>
          <div>AI Analiz: <strong>{tokenStats.itemsSentToAi}</strong></div>
          <div>Harcanan: <strong>~{spentTokens.toLocaleString("tr-TR")}</strong></div>
        </div>
      </div>
    </div>
  );
}
