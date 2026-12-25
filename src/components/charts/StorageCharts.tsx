import { useI18n } from "../../i18n";
import type { ScoredItem } from "../../types";
import { formatBytes } from "../../utils/format";

interface StorageChartsProps {
  items: ScoredItem[];
}

export function StorageCharts({ items }: StorageChartsProps) {
  const { t, translateCategory } = useI18n();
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
    .slice(0, 5);
  const maxCatBytes = categories[0]?.[1] ?? 1;
  const totalRiskBytes = Math.max(1, safeBytes + reviewBytes + keepBytes);

  return (
    <section className="card charts-card">
      <div>
        <div
          style={{
            fontSize: "13px",
            fontWeight: 600,
            color: "var(--text-secondary)",
            marginBottom: "12px",
          }}
        >
          {t("charts.riskDistribution")}
        </div>

        <div
          style={{
            display: "flex",
            height: "12px",
            borderRadius: "999px",
            overflow: "hidden",
            background: "var(--bg-base)",
            marginBottom: "14px",
            gap: "2px",
          }}
        >
          {safeBytes > 0 && (
            <div
              style={{
                width: `${(safeBytes / totalRiskBytes) * 100}%`,
                background: "var(--green)",
                borderRadius: "999px",
              }}
            />
          )}
          {reviewBytes > 0 && (
            <div
              style={{
                width: `${(reviewBytes / totalRiskBytes) * 100}%`,
                background: "var(--amber)",
                borderRadius: "999px",
              }}
            />
          )}
          {keepBytes > 0 && (
            <div
              style={{
                width: `${(keepBytes / totalRiskBytes) * 100}%`,
                background: "var(--red)",
                borderRadius: "999px",
              }}
            />
          )}
        </div>

        <div style={{ display: "flex", gap: "18px", flexWrap: "wrap", fontSize: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span style={{ width: 8, height: 8, borderRadius: 99, background: "var(--green)" }} />
            <span style={{ color: "var(--text-secondary)" }}>{t("risk.safeLabel")}</span>
            <strong>{formatBytes(safeBytes)}</strong>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span style={{ width: 8, height: 8, borderRadius: 99, background: "var(--amber)" }} />
            <span style={{ color: "var(--text-secondary)" }}>{t("risk.reviewLabel")}</span>
            <strong>{formatBytes(reviewBytes)}</strong>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span style={{ width: 8, height: 8, borderRadius: 99, background: "var(--red)" }} />
            <span style={{ color: "var(--text-secondary)" }}>{t("risk.keepLabel")}</span>
            <strong>{formatBytes(keepBytes)}</strong>
          </div>
        </div>
      </div>

      <div>
        <div
          style={{
            fontSize: "13px",
            fontWeight: 600,
            color: "var(--text-secondary)",
            marginBottom: "10px",
          }}
        >
          {t("charts.topCategories")}
        </div>

        {categories.length === 0 ? (
          <p style={{ fontSize: "13px", color: "var(--text-muted)" }}>{t("charts.noData")}</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {categories.map(([cat, bytes]) => {
              const pct = Math.max(4, (bytes / maxCatBytes) * 100);
              return (
                <div
                  key={cat}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "115px 1fr 72px",
                    alignItems: "center",
                    gap: "10px",
                    fontSize: "12px",
                  }}
                >
                  <span
                    style={{
                      color: "var(--text-secondary)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {translateCategory(cat)}
                  </span>
                  <div className="progress-track" style={{ margin: 0, height: "6px" }}>
                    <div
                      className="progress-fill"
                      style={{ width: `${pct}%`, background: "var(--accent)" }}
                    />
                  </div>
                  <span className="mono" style={{ textAlign: "right", color: "var(--text-primary)" }}>
                    {formatBytes(bytes)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
