import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  File,
  FileCode2,
  Folder,
  FolderOpen,
  Layers,
  Search,
} from "lucide-react";
import type {
  DuplicateGroup,
  ExportFormat,
  RiskLevel,
  ScanSummaryResponse,
  ScoredItem,
  TokenStats,
} from "../../types";
import {
  formatAge,
  formatBytes,
  formatDuration,
  formatSourceLabel,
} from "../../utils/format";
import { StorageCharts } from "../charts/StorageCharts";

interface DashboardViewProps {
  summary: ScanSummaryResponse;
  phase1Items: ScoredItem[];
  phase2Items: ScoredItem[];
  duplicates: DuplicateGroup[];
  tokenStats: TokenStats;
  phase2Loaded: boolean;
  phase2Running: boolean;
  onRunPhase2: () => void;
  onCopyPath: (path: string) => void;
  onRevealPath: (path: string) => void;
  onExport: (format: ExportFormat) => void;
  onNewScan: () => void;
}

type TabKey = "phase1" | "phase2" | "duplicates";
type SortKey = "size" | "priority" | "age" | "importance";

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
  tokenStats,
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
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  // Varsayılan sıralama: Boyuta göre büyükten küçüğe
  const [sortBy, setSortBy] = useState<SortKey>("size");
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

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const i of activeItems) set.add(i.category);
    return Array.from(set).sort();
  }, [activeItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeItems
      .filter((item) => {
        if (riskFilter !== "ALL" && item.riskLevel !== riskFilter) return false;
        if (categoryFilter !== "ALL" && item.category !== categoryFilter)
          return false;
        if (q) {
          const hay =
            `${item.path} ${item.category} ${item.reasonTr}`.toLowerCase();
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
          case "importance":
            return a.importanceScore - b.importanceScore || b.sizeBytes - a.sizeBytes;
        }
      });
  }, [activeItems, riskFilter, categoryFilter, search, sortBy]);

  const safeReclaimBytes = useMemo(
    () =>
      allItems
        .filter((i) => i.riskLevel === "GÜVENLİ")
        .reduce((acc, i) => acc + i.sizeBytes, 0),
    [allItems],
  );
  const reviewBytes = useMemo(
    () =>
      allItems
        .filter((i) => i.riskLevel === "İNCELE")
        .reduce((acc, i) => acc + i.sizeBytes, 0),
    [allItems],
  );
  const dupWastedBytes = useMemo(
    () => duplicates.reduce((acc, g) => acc + g.wastedBytes, 0),
    [duplicates],
  );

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
          <h1 style={{ fontSize: "19px", fontWeight: 700, letterSpacing: "-0.02em" }}>
            {summary.targetPath}
          </h1>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "6px" }}>
            <span className="chip">
              {summary.totalFiles.toLocaleString("tr-TR")} dosya
            </span>
            <span className="chip">{formatDuration(summary.durationMs)}</span>
            {tokenStats.tokensSavedLocally > 0 && (
              <span className="chip">
                ~{tokenStats.tokensSavedLocally.toLocaleString("tr-TR")} token tasarrufu
              </span>
            )}
          </div>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button className="btn" onClick={() => onExport("markdown")}>
            <Download size={14} />
            <span>.md</span>
          </button>
          <button className="btn" onClick={() => onExport("html")}>
            <FileCode2 size={14} />
            <span>.html</span>
          </button>
          <button className="btn btn-primary" onClick={onNewScan}>
            <span>Yeni Tarama</span>
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Toplam Boyut</div>
          <div className="kpi-value">{formatBytes(summary.totalBytes)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Güvenli Alan</div>
          <div className="kpi-value" style={{ color: "var(--green)" }}>
            {formatBytes(safeReclaimBytes)}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">İncelenecek</div>
          <div className="kpi-value" style={{ color: "var(--amber)" }}>
            {formatBytes(reviewBytes)}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Kopya Kazancı</div>
          <div className="kpi-value">
            {phase2Loaded ? formatBytes(dupWastedBytes) : "—"}
          </div>
        </div>
      </div>

      <StorageCharts items={allItems} />

      <section className="card">
        <div className="tabs-bar">
          <div className="segmented">
            <button
              className={`tab-btn ${activeTab === "phase1" ? "active" : ""}`}
              onClick={() => setActiveTab("phase1")}
            >
              Büyükler ({phase1Items.length})
            </button>
            <button
              className={`tab-btn ${activeTab === "phase2" ? "active" : ""}`}
              onClick={() => setActiveTab("phase2")}
            >
              Küçükler & Artıklar ({phase2Items.length})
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
                {phase2Running ? "Derin tarama sürüyor..." : "Faz 2 & Kopyaları Tara"}
              </span>
            </button>
          )}
        </div>

        {activeTab === "duplicates" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {!phase2Loaded ? (
              <p style={{ color: "var(--text-secondary)", fontSize: "13px", padding: "12px 0" }}>
                Kopya dosyaları bulmak için sağ üstteki <strong>Faz 2 &amp; Kopyaları Tara</strong> düğmesine basın.
              </p>
            ) : duplicates.length === 0 ? (
              <p style={{ color: "var(--text-secondary)", fontSize: "13px", padding: "12px 0" }}>
                Eşik üstü birebir kopya bulunamadı.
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
                      +{formatBytes(group.wastedBytes)} kazanç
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
                  placeholder="Ara..."
                />
              </div>

              <select
                className="select"
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value as RiskLevel | "ALL")}
              >
                <option value="ALL">Tüm Riskler</option>
                <option value="GÜVENLİ">Güvenli</option>
                <option value="İNCELE">İncele</option>
                <option value="DOKUNMA">Dokunma</option>
              </select>

              <select
                className="select"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="ALL">Tüm Kategoriler</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                className="select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
              >
                <option value="size">Boyut (Büyükten Küçüğe)</option>
                <option value="priority">Öncelik Puanı</option>
                <option value="age">Yaş (En Eski)</option>
                <option value="importance">En Düşük Önem</option>
              </select>
            </div>

            <div className="split-layout">
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Boyut</th>
                      <th>Öğe</th>
                      <th>Risk</th>
                      <th>Kategori</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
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
                              <div style={{ display: "flex", alignItems: "center", gap: "9px" }}>
                                {item.itemType === "folded_dir" ? (
                                  <Folder size={15} color="var(--text-secondary)" style={{ flexShrink: 0 }} />
                                ) : (
                                  <File size={15} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                                )}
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
                            <td style={{ color: "var(--text-secondary)", whiteSpace: "nowrap" }}>
                              {item.category}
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
                  <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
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
                        Öncelik <strong>{selectedItem.priorityScore}/100</strong>
                      </span>
                    </div>

                    <div>
                      <div style={{ fontSize: "18px", fontWeight: 700 }}>
                        {formatBytes(selectedItem.sizeBytes)}
                      </div>
                      <div
                        className="mono"
                        style={{
                          fontSize: "11px",
                          color: "var(--text-secondary)",
                          wordBreak: "break-all",
                          marginTop: "6px",
                          padding: "8px 10px",
                          background: "var(--bg-surface)",
                          borderRadius: "var(--radius-sm)",
                          border: "1px solid var(--border-subtle)",
                        }}
                      >
                        {selectedItem.path}
                      </div>
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: "8px",
                        fontSize: "12px",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <div>Yaş: <strong style={{ color: "var(--text-primary)" }}>{formatAge(selectedItem.ageDays)}</strong></div>
                      <div>Önem: <strong style={{ color: "var(--text-primary)" }}>{selectedItem.importanceScore}/10</strong></div>
                      <div>Dosya: <strong style={{ color: "var(--text-primary)" }}>{selectedItem.fileCount.toLocaleString("tr-TR")}</strong></div>
                      <div>Kaynak: <strong style={{ color: "var(--text-primary)" }}>{formatSourceLabel(selectedItem.source)}</strong></div>
                    </div>

                    <div style={{ fontSize: "13px", lineHeight: 1.55 }}>
                      {selectedItem.reasonTr}
                    </div>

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
                      <strong style={{ color: "var(--text-primary)", display: "block", marginBottom: "2px" }}>
                        Kontrol İpucu
                      </strong>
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
                  <div style={{ textAlign: "center", padding: "28px 12px", color: "var(--text-muted)" }}>
                    <Layers size={22} style={{ marginBottom: "8px" }} />
                    <p style={{ fontSize: "13px" }}>Detay için bir satır seçin.</p>
                  </div>
                )}
              </aside>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
