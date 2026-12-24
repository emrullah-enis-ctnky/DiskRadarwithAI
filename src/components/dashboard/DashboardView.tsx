import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FolderOpen,
  Layers,
  Search,
  Sparkles,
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
type SortKey = "priority" | "size" | "age" | "importance";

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
  const [sortBy, setSortBy] = useState<SortKey>("priority");
  const [selectedItem, setSelectedItem] = useState<ScoredItem | null>(
    phase1Items[0] ?? null,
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
          case "priority":
            return b.priorityScore - a.priorityScore || b.sizeBytes - a.sizeBytes;
          case "size":
            return b.sizeBytes - a.sizeBytes;
          case "age":
            return b.ageDays - a.ageDays;
          case "importance":
            return a.importanceScore - b.importanceScore;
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
          <h1 style={{ fontSize: "20px", fontWeight: 700 }}>
            Analiz Raporu — <span className="mono">{summary.targetPath}</span>
          </h1>
          <p style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "3px" }}>
            {summary.totalFiles.toLocaleString("tr-TR")} dosya ·{" "}
            {summary.foldedDirCount.toLocaleString("tr-TR")} katlanmış klasör ·{" "}
            {formatDuration(summary.durationMs)}
          </p>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button className="btn" onClick={() => onExport("markdown")}>
            <Download size={14} />
            <span>Markdown (.md)</span>
          </button>
          <button className="btn" onClick={() => onExport("html")}>
            <FileCode2 size={14} />
            <span>Çevrimdışı HTML</span>
          </button>
          <button className="btn btn-primary" onClick={onNewScan}>
            <span>Yeni Tarama</span>
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Toplam Taranan Boyut</div>
          <div className="kpi-value">{formatBytes(summary.totalBytes)}</div>
          <div className="kpi-sub">
            {summary.totalDirs.toLocaleString("tr-TR")} klasör
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">GÜVENLİ Kurtarılabilir Alan</div>
          <div className="kpi-value" style={{ color: "#4ade80" }}>
            {formatBytes(safeReclaimBytes)}
          </div>
          <div className="kpi-sub">En yüksek silme önceliği</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">İNCELE Potansiyel Alan</div>
          <div className="kpi-value" style={{ color: "#fbbf24" }}>
            {formatBytes(reviewBytes)}
          </div>
          <div className="kpi-sub">Kontrol ipuçlarıyla gözden geçirin</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">SHA-256 Kopya Kazancı</div>
          <div className="kpi-value" style={{ color: "var(--accent-cyan)" }}>
            {phase2Loaded ? formatBytes(dupWastedBytes) : "—"}
          </div>
          <div className="kpi-sub">
            {phase2Loaded
              ? `${duplicates.length} birebir kopya grubu`
              : "Faz 2 çalıştırıldığında hesaplanır"}
          </div>
        </div>
      </div>

      <StorageCharts items={allItems} tokenStats={tokenStats} />

      <section className="card">
        <div className="tabs-bar">
          <div className="tabs-group">
            <button
              className={`tab-btn ${activeTab === "phase1" ? "active" : ""}`}
              onClick={() => setActiveTab("phase1")}
            >
              Faz 1: Büyükler ({phase1Items.length})
            </button>
            <button
              className={`tab-btn ${activeTab === "phase2" ? "active" : ""}`}
              onClick={() => setActiveTab("phase2")}
            >
              Faz 2: Küçükler & Artıklar ({phase2Items.length})
            </button>
            <button
              className={`tab-btn ${activeTab === "duplicates" ? "active" : ""}`}
              onClick={() => setActiveTab("duplicates")}
            >
              Kopyalar SHA-256 ({duplicates.length})
            </button>
          </div>

          {!phase2Loaded && (
            <button
              className="btn btn-primary"
              onClick={onRunPhase2}
              disabled={phase2Running}
            >
              <Sparkles size={14} />
              <span>
                {phase2Running
                  ? "Faz 2 & SHA-256 Çalışıyor..."
                  : "Faz 2 + Kopya Analizini Başlat"}
              </span>
            </button>
          )}
        </div>

        {activeTab === "duplicates" ? (
          <div style={{ marginTop: "14px", display: "flex", flexDirection: "column", gap: "12px" }}>
            {!phase2Loaded ? (
              <p style={{ color: "var(--text-secondary)", fontSize: "13px" }}>
                İki aşamalı SHA-256 kopya tespiti için yukarıdaki{" "}
                <strong>Faz 2 + Kopya Analizini Başlat</strong> düğmesine tıklayın.
              </p>
            ) : duplicates.length === 0 ? (
              <p style={{ color: "var(--text-secondary)", fontSize: "13px" }}>
                Eşik üstü birebir kopya dosya bulunamadı.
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
                      {group.paths.length} Kopya · Tekil: {formatBytes(group.fileSize)}
                    </strong>
                    <span style={{ color: "#4ade80", fontWeight: 700 }}>
                      Kazanç: {formatBytes(group.wastedBytes)}
                    </span>
                  </div>
                  <div className="mono" style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "8px" }}>
                    SHA-256: {group.sha256.slice(0, 24)}…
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
                          padding: "6px 8px",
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
              <div style={{ position: "relative", flex: 1, minWidth: "220px" }}>
                <Search
                  size={14}
                  style={{
                    position: "absolute",
                    left: "11px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "var(--text-muted)",
                  }}
                />
                <input
                  className="input"
                  style={{ width: "100%", paddingLeft: "32px" }}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Yol, kategori veya gerekçe ara..."
                />
              </div>

              <select
                className="select"
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value as RiskLevel | "ALL")}
              >
                <option value="ALL">Tüm Riskler</option>
                <option value="GÜVENLİ">GÜVENLİ</option>
                <option value="İNCELE">İNCELE</option>
                <option value="DOKUNMA">DOKUNMA</option>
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
                <option value="priority">Sırala: Öncelik (0–100)</option>
                <option value="size">Sırala: Boyut</option>
                <option value="age">Sırala: Yaş</option>
                <option value="importance">Sırala: En Düşük Önem</option>
              </select>
            </div>

            <div className="split-layout">
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Öncelik</th>
                      <th>Risk</th>
                      <th>Yol / Öğe</th>
                      <th>Boyut</th>
                      <th>Yaş</th>
                      <th>Kategori</th>
                      <th>İşlem</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          style={{
                            textAlign: "center",
                            padding: "24px",
                            color: "var(--text-muted)",
                          }}
                        >
                          Filtreyle eşleşen öğe bulunamadı.
                        </td>
                      </tr>
                    ) : (
                      filteredItems.map((item) => (
                        <tr
                          key={item.id}
                          className={selectedItem?.id === item.id ? "selected" : ""}
                          onClick={() => setSelectedItem(item)}
                          style={{ cursor: "pointer" }}
                        >
                          <td>
                            <span className="priority-badge">{item.priorityScore}</span>
                          </td>
                          <td>
                            <span className={`risk-pill ${riskClass(item.riskLevel)}`}>
                              {item.riskLevel}
                            </span>
                          </td>
                          <td>
                            <span className="mono truncate-path" title={item.path}>
                              {item.itemType === "folded_dir" ? "📁 " : "📄 "}
                              {item.path}
                            </span>
                            <span
                              style={{
                                fontSize: "11px",
                                color: "var(--text-muted)",
                                display: "block",
                                marginTop: "2px",
                              }}
                            >
                              {item.reasonTr}
                            </span>
                          </td>
                          <td className="mono">{formatBytes(item.sizeBytes)}</td>
                          <td>{formatAge(item.ageDays)}</td>
                          <td>{item.category}</td>
                          <td>
                            <div
                              style={{ display: "flex", gap: "6px" }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                className="btn btn-sm"
                                title="Yolu Kopyala"
                                onClick={() => handleCopy(item.path)}
                              >
                                {copiedPath === item.path ? (
                                  <Check size={12} color="#4ade80" />
                                ) : (
                                  <Copy size={12} />
                                )}
                              </button>
                              <button
                                className="btn btn-sm"
                                title="Klasörde Göster"
                                onClick={() => onRevealPath(item.path)}
                              >
                                <FolderOpen size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <aside className="card" style={{ background: "var(--bg-elevated)" }}>
                {selectedItem ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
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
                        Öncelik: <strong>{selectedItem.priorityScore}/100</strong>
                      </span>
                    </div>

                    <div>
                      <div className="field-label">Tam Yol</div>
                      <div
                        className="mono"
                        style={{
                          wordBreak: "break-all",
                          marginTop: "4px",
                          padding: "8px",
                          background: "var(--bg-surface)",
                          borderRadius: "var(--radius-sm)",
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
                      }}
                    >
                      <div>Boyut: <strong>{formatBytes(selectedItem.sizeBytes)}</strong></div>
                      <div>Yaş: <strong>{formatAge(selectedItem.ageDays)}</strong></div>
                      <div>Önem: <strong>{selectedItem.importanceScore}/10</strong></div>
                      <div>Dosya: <strong>{selectedItem.fileCount.toLocaleString("tr-TR")}</strong></div>
                      <div>Kategori: <strong>{selectedItem.category}</strong></div>
                      <div>Kaynak: <strong>{formatSourceLabel(selectedItem.source)}</strong></div>
                    </div>

                    {selectedItem.topExtensions.length > 0 && (
                      <div>
                        <div className="field-label">Baskın Uzantılar</div>
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "4px" }}>
                          {selectedItem.topExtensions.map((ext) => (
                            <span
                              key={ext}
                              className="mono"
                              style={{
                                padding: "2px 7px",
                                background: "var(--bg-surface)",
                                borderRadius: "999px",
                                fontSize: "11px",
                              }}
                            >
                              {ext}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div>
                      <div className="field-label">Analiz Gerekçesi</div>
                      <p style={{ fontSize: "13px", marginTop: "4px", lineHeight: 1.5 }}>
                        {selectedItem.reasonTr}
                      </p>
                    </div>

                    <div
                      style={{
                        padding: "10px 12px",
                        borderRadius: "var(--radius-md)",
                        background: "rgba(34, 211, 238, 0.08)",
                        border: "1px solid rgba(34, 211, 238, 0.25)",
                      }}
                    >
                      <div className="field-label" style={{ color: "var(--accent-cyan)" }}>
                        Kontrol İpucu
                      </div>
                      <p style={{ fontSize: "12px", marginTop: "4px", lineHeight: 1.5 }}>
                        {selectedItem.checkTipTr}
                      </p>
                    </div>

                    <div style={{ display: "flex", gap: "8px", marginTop: "4px" }}>
                      <button
                        className="btn"
                        style={{ flex: 1 }}
                        onClick={() => handleCopy(selectedItem.path)}
                      >
                        <Copy size={13} />
                        <span>Yolu Kopyala</span>
                      </button>
                      <button
                        className="btn btn-primary"
                        style={{ flex: 1 }}
                        onClick={() => onRevealPath(selectedItem.path)}
                      >
                        <FolderOpen size={13} />
                        <span>Klasörde Göster</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ textAlign: "center", padding: "24px", color: "var(--text-muted)" }}>
                    <Layers size={24} style={{ marginBottom: "8px" }} />
                    <p style={{ fontSize: "13px" }}>
                      Detayları görmek için tablodan bir öğe seçin.
                    </p>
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
