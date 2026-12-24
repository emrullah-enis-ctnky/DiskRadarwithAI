import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FolderOpen,
  Search,
} from "lucide-react";
import type {
  DuplicateGroup,
  ExportFormat,
  RiskLevel,
  ScanSummaryResponse,
  ScoredItem,
} from "../../types";
import { formatAge, formatBytes } from "../../utils/format";
import { ItemIcon } from "../common/ItemIcon";

interface DashboardViewProps {
  summary: ScanSummaryResponse;
  phase1Items: ScoredItem[];
  phase2Items: ScoredItem[];
  duplicates: DuplicateGroup[];
  phase2Loaded: boolean;
  phase2Running: boolean;
  onRunPhase2: () => void;
  onCopyPath: (path: string) => void;
  onRevealPath: (path: string) => void;
  onExport: (format: ExportFormat) => void;
  onNewScan: () => void;
}

type TabKey = "phase1" | "phase2" | "duplicates";
type SortKey = "size" | "priority" | "age";

function splitPathParts(fullPath: string): { name: string; parent: string } {
  const normalized = fullPath.replace(/\\/g, "/").replace(/\/+$/, "");
  const idx = normalized.lastIndexOf("/");
  if (idx <= 0) return { name: fullPath, parent: "" };
  return {
    name: normalized.slice(idx + 1),
    parent: normalized.slice(0, idx),
  };
}

export function DashboardView({
  summary,
  phase1Items,
  phase2Items,
  duplicates,
  phase2Loaded,
  phase2Running,
  onRunPhase2,
  onCopyPath,
  onRevealPath,
  onExport,
  onNewScan,
}: DashboardViewProps) {
  const [activeTab, setActiveTab] = useState<TabKey>("phase1");
  const [riskFilter, setRiskFilter] = useState<RiskLevel | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("size");
  const [exportOpen, setExportOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<ScoredItem | null>(
    () =>
      [...phase1Items].sort((a, b) => b.sizeBytes - a.sizeBytes)[0] ?? null,
  );
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const allItems = useMemo(
    () => [...phase1Items, ...phase2Items],
    [phase1Items, phase2Items],
  );

  const activeItems = activeTab === "phase1" ? phase1Items : phase2Items;

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeItems
      .filter((item) => {
        if (riskFilter !== "ALL" && item.riskLevel !== riskFilter) return false;
        if (q) {
          const hay = `${item.path} ${item.category}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case "size":
            return b.sizeBytes - a.sizeBytes || b.priorityScore - a.priorityScore;
          case "priority":
            return b.priorityScore - a.priorityScore || b.sizeBytes - a.sizeBytes;
          case "age":
            return b.ageDays - a.ageDays || b.sizeBytes - a.sizeBytes;
        }
      });
  }, [activeItems, riskFilter, search, sortBy]);

  const { safeBytes, reviewBytes, keepBytes } = useMemo(() => {
    let safe = 0;
    let review = 0;
    let keep = 0;
    for (const i of allItems) {
      if (i.riskLevel === "GÜVENLİ") safe += i.sizeBytes;
      else if (i.riskLevel === "İNCELE") review += i.sizeBytes;
      else keep += i.sizeBytes;
    }
    return { safeBytes: safe, reviewBytes: review, keepBytes: keep };
  }, [allItems]);

  const dupWastedBytes = useMemo(
    () => duplicates.reduce((acc, g) => acc + g.wastedBytes, 0),
    [duplicates],
  );

  const totalBarBytes = Math.max(1, safeBytes + reviewBytes + keepBytes);

  const handleCopy = (path: string) => {
    onCopyPath(path);
    setCopiedPath(path);
    setTimeout(() => setCopiedPath(null), 1600);
  };

  const riskClass = (risk: RiskLevel) =>
    risk === "GÜVENLİ"
      ? "risk-guvenli"
      : risk === "İNCELE"
        ? "risk-incele"
        : "risk-dokunma";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {/* Tek, sade üst özet kartı */}
      <section className="card" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <div>
            <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
              {summary.targetPath}
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: "14px", marginTop: "2px", flexWrap: "wrap" }}>
              <span style={{ fontSize: "26px", fontWeight: 700, letterSpacing: "-0.03em" }}>
                {formatBytes(summary.totalBytes)}
              </span>
              <span style={{ fontSize: "13px", color: "var(--green)", fontWeight: 600 }}>
                {formatBytes(safeBytes)} güvenle temizlenebilir
              </span>
              <span style={{ fontSize: "13px", color: "var(--amber)", fontWeight: 500 }}>
                {formatBytes(reviewBytes)} incelenebilir
              </span>
              {phase2Loaded && dupWastedBytes > 0 && (
                <span style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                  {formatBytes(dupWastedBytes)} kopya
                </span>
              )}
            </div>
          </div>

          <div style={{ display: "flex", gap: "8px", alignItems: "center", position: "relative" }}>
            <div style={{ position: "relative" }}>
              <button className="btn" onClick={() => setExportOpen((o) => !o)}>
                <Download size={14} />
                <span>Rapor Al</span>
              </button>
              {exportOpen && (
                <div
                  style={{
                    position: "absolute",
                    right: 0,
                    top: "calc(100% + 6px)",
                    background: "var(--bg-surface)",
                    border: "1px solid var(--border-strong)",
                    borderRadius: "var(--radius-md)",
                    boxShadow: "var(--shadow-md)",
                    padding: "6px",
                    minWidth: "170px",
                    zIndex: 30,
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                  }}
                >
                  <button
                    className="btn"
                    style={{ border: "none", justifyContent: "flex-start" }}
                    onClick={() => {
                      setExportOpen(false);
                      onExport("html");
                    }}
                  >
                    HTML Raporu (.html)
                  </button>
                  <button
                    className="btn"
                    style={{ border: "none", justifyContent: "flex-start" }}
                    onClick={() => {
                      setExportOpen(false);
                      onExport("markdown");
                    }}
                  >
                    Markdown (.md)
                  </button>
                </div>
              )}
            </div>

            <button className="btn btn-primary" onClick={onNewScan}>
              <span>Yeni Tarama</span>
            </button>
          </div>
        </div>

        {/* Tek ince görsel dağılım çubuğu */}
        <div
          style={{
            display: "flex",
            height: "8px",
            borderRadius: "999px",
            overflow: "hidden",
            background: "var(--bg-base)",
            gap: "2px",
          }}
        >
          {safeBytes > 0 && (
            <div
              style={{
                width: `${(safeBytes / totalBarBytes) * 100}%`,
                background: "var(--green)",
                borderRadius: "999px",
              }}
            />
          )}
          {reviewBytes > 0 && (
            <div
              style={{
                width: `${(reviewBytes / totalBarBytes) * 100}%`,
                background: "var(--amber)",
                borderRadius: "999px",
              }}
            />
          )}
          {keepBytes > 0 && (
            <div
              style={{
                width: `${(keepBytes / totalBarBytes) * 100}%`,
                background: "var(--red)",
                borderRadius: "999px",
              }}
            />
          )}
        </div>
      </section>

      {/* Ana dosya listesi ve detay */}
      <section className="card">
        <div className="tabs-bar">
          <div className="segmented">
            <button
              className={`tab-btn ${activeTab === "phase1" ? "active" : ""}`}
              onClick={() => setActiveTab("phase1")}
            >
              Büyük Dosyalar ({phase1Items.length})
            </button>
            <button
              className={`tab-btn ${activeTab === "phase2" ? "active" : ""}`}
              onClick={() => setActiveTab("phase2")}
            >
              Küçük Artıklar ({phase2Items.length})
            </button>
            <button
              className={`tab-btn ${activeTab === "duplicates" ? "active" : ""}`}
              onClick={() => setActiveTab("duplicates")}
            >
              Kopyalar ({duplicates.length})
            </button>
          </div>

          {!phase2Loaded && (
            <button
              className="btn"
              onClick={onRunPhase2}
              disabled={phase2Running}
            >
              <span>
                {phase2Running ? "Taranıyor..." : "Kopyaları & Artıkları Tara"}
              </span>
            </button>
          )}
        </div>

        {activeTab === "duplicates" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {!phase2Loaded ? (
              <p style={{ color: "var(--text-secondary)", fontSize: "13px", padding: "12px 0" }}>
                Aynı dosyaların kopyalarını bulmak için <strong>Kopyaları &amp; Artıkları Tara</strong> butonuna tıklayın.
              </p>
            ) : duplicates.length === 0 ? (
              <p style={{ color: "var(--text-secondary)", fontSize: "13px", padding: "12px 0" }}>
                Kopya dosya bulunamadı.
              </p>
            ) : (
              duplicates.map((group) => (
                <div
                  key={group.sha256}
                  style={{
                    background: "var(--bg-elevated)",
                    border: "1px solid var(--border-subtle)",
                    borderRadius: "var(--radius-md)",
                    padding: "14px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      marginBottom: "8px",
                      fontSize: "13px",
                    }}
                  >
                    <strong>
                      {group.paths.length} kopya · {formatBytes(group.fileSize)}
                    </strong>
                    <span style={{ color: "var(--green)", fontWeight: 600 }}>
                      +{formatBytes(group.wastedBytes)} alan açılır
                    </span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    {group.paths.map((p) => (
                      <div
                        key={p}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "8px",
                          padding: "7px 10px",
                          background: "var(--bg-surface)",
                          borderRadius: "var(--radius-sm)",
                        }}
                      >
                        <span className="mono" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                          {p}
                        </span>
                        <div style={{ display: "flex", gap: "6px", flexShrink: 0 }}>
                          <button className="btn btn-sm" onClick={() => handleCopy(p)}>
                            {copiedPath === p ? <Check size={12} /> : <Copy size={12} />}
                          </button>
                          <button className="btn btn-sm" onClick={() => onRevealPath(p)}>
                            <FolderOpen size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <>
            <div className="filters-bar">
              <div style={{ position: "relative", flex: 1, minWidth: "200px" }}>
                <Search
                  size={14}
                  style={{
                    position: "absolute",
                    left: "12px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "var(--text-muted)",
                  }}
                />
                <input
                  className="input"
                  style={{ width: "100%", paddingLeft: "34px" }}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Dosya veya klasör ara..."
                />
              </div>

              <select
                className="select"
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value as RiskLevel | "ALL")}
              >
                <option value="ALL">Tümü</option>
                <option value="GÜVENLİ">Güvenli</option>
                <option value="İNCELE">İncele</option>
                <option value="DOKUNMA">Dokunma</option>
              </select>

              <select
                className="select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
              >
                <option value="size">Büyükten Küçüğe</option>
                <option value="priority">Önerilen Sıra</option>
                <option value="age">En Eski</option>
              </select>
            </div>

            <div className="split-layout">
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Boyut</th>
                      <th>Dosya / Klasör</th>
                      <th>Durum</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          style={{
                            textAlign: "center",
                            padding: "28px",
                            color: "var(--text-muted)",
                          }}
                        >
                          Sonuç bulunamadı.
                        </td>
                      </tr>
                    ) : (
                      filteredItems.map((item) => {
                        const { name, parent } = splitPathParts(item.path);
                        return (
                          <tr
                            key={item.id}
                            className={selectedItem?.id === item.id ? "selected" : ""}
                            onClick={() => setSelectedItem(item)}
                            style={{ cursor: "pointer" }}
                          >
                            <td className="mono" style={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                              {formatBytes(item.sizeBytes)}
                            </td>
                            <td>
                              <div style={{ display: "flex", alignItems: "center", gap: "11px" }}>
                                <ItemIcon item={item} size="sm" />
                                <div style={{ minWidth: 0 }}>
                                  <span className="item-name" title={item.path}>
                                    {name}
                                  </span>
                                  {parent && (
                                    <span className="item-parent mono" title={parent}>
                                      {parent}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td>
                              <span className={`risk-pill ${riskClass(item.riskLevel)}`}>
                                {item.riskLevel}
                              </span>
                            </td>
                            <td>
                              <div
                                style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  className="btn btn-sm"
                                  title="Yolu Kopyala"
                                  onClick={() => handleCopy(item.path)}
                                >
                                  {copiedPath === item.path ? (
                                    <Check size={13} color="var(--green)" />
                                  ) : (
                                    <Copy size={13} />
                                  )}
                                </button>
                                <button
                                  className="btn btn-sm"
                                  title="Klasörde Göster"
                                  onClick={() => onRevealPath(item.path)}
                                >
                                  <FolderOpen size={13} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <aside className="detail-panel">
                {selectedItem ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span className={`risk-pill ${riskClass(selectedItem.riskLevel)}`}>
                        {selectedItem.riskLevel}
                      </span>
                      <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                        {selectedItem.category} · {formatAge(selectedItem.ageDays)}
                      </span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                      <ItemIcon item={selectedItem} size="lg" />
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: "15px",
                            fontWeight: 700,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                          title={splitPathParts(selectedItem.path).name}
                        >
                          {splitPathParts(selectedItem.path).name}
                        </div>
                        <div
                          style={{
                            fontSize: "22px",
                            fontWeight: 700,
                            letterSpacing: "-0.02em",
                            marginTop: "2px",
                          }}
                        >
                          {formatBytes(selectedItem.sizeBytes)}
                        </div>
                      </div>
                    </div>

                    <p style={{ fontSize: "13px", lineHeight: 1.55 }}>
                      {selectedItem.reasonTr}
                    </p>

                    <div
                      style={{
                        padding: "10px 12px",
                        borderRadius: "var(--radius-md)",
                        background: "var(--bg-surface)",
                        border: "1px solid var(--border-subtle)",
                        fontSize: "12px",
                        color: "var(--text-secondary)",
                        lineHeight: 1.5,
                      }}
                    >
                      {selectedItem.checkTipTr}
                    </div>

                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        className="btn"
                        style={{ flex: 1 }}
                        onClick={() => handleCopy(selectedItem.path)}
                      >
                        <Copy size={13} />
                        <span>Kopyala</span>
                      </button>
                      <button
                        className="btn btn-primary"
                        style={{ flex: 1 }}
                        onClick={() => onRevealPath(selectedItem.path)}
                      >
                        <FolderOpen size={13} />
                        <span>Klasörde Aç</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p style={{ textAlign: "center", padding: "24px 8px", fontSize: "13px", color: "var(--text-muted)" }}>
                    Detay için bir dosya seçin.
                  </p>
                )}
              </aside>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
