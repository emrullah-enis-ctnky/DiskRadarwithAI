import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Download, FolderOpen, Radar, Search, Sparkles, Trash2 } from "lucide-react";
import { useI18n } from "../../i18n";
import type {
  DeleteResultDto,
  DuplicateGroup,
  ExportFormat,
  RiskLevel,
  ScanSummaryResponse,
  ScoredItem,
  TreeEntryDto,
} from "../../types";
import { formatBytes } from "../../utils/format";
import { CustomSelect } from "../common/CustomSelect";
import { ItemIcon } from "../common/ItemIcon";
import { ConfirmDeleteModal } from "../modals/ConfirmDeleteModal";
import { AllFilesTreeView } from "./AllFilesTreeView";
import { FileTreeView } from "./FileTreeView";

interface DashboardViewProps {
  summary: ScanSummaryResponse;
  phase1Items: ScoredItem[];
  phase2Items: ScoredItem[];
  duplicates: DuplicateGroup[];
  onCopyPath: (path: string) => void;
  onRevealPath: (path: string) => void;
  onDeletePath: (path: string) => Promise<DeleteResultDto>;
  onExport: (format: ExportFormat) => void;
  onNewScan: () => void;
}

type TabKey = "phase1" | "phase2" | "duplicates" | "all_files";
type SortKey = "recommended" | "size" | "age";

function riskRank(risk: RiskLevel): number {
  if (risk === "GÜVENLİ") return 0;
  if (risk === "İNCELE") return 1;
  return 2;
}

function compareRecommended(a: ScoredItem, b: ScoredItem): number {
  return riskRank(a.riskLevel) - riskRank(b.riskLevel) || b.sizeBytes - a.sizeBytes;
}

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
  onCopyPath,
  onRevealPath,
  onDeletePath,
  onExport,
  onNewScan,
}: DashboardViewProps) {
  const { t, locale, translateRisk, translateCategory, formatAge } = useI18n();
  const [activeTab, setActiveTab] = useState<TabKey>("phase1");
  const [riskFilter, setRiskFilter] = useState<RiskLevel | "ALL">("ALL");
  const [search, setSearch] = useState("");
  // Varsayılan sıralama: Önerilen (önce GÜVENLİ büyük→küçük, sonra İNCELE büyük→küçük, sonra DOKUNMA)
  const [sortBy, setSortBy] = useState<SortKey>("recommended");
  const [exportOpen, setExportOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<ScoredItem | null>(
    () => [...phase1Items].sort(compareRecommended)[0] ?? null,
  );
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [deletedPaths, setDeletedPaths] = useState<Set<string>>(() => new Set());
  const [deleteTarget, setDeleteTarget] = useState<ScoredItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedItem([...phase1Items].sort(compareRecommended)[0] ?? null);
    setActiveTab("phase1");
    setDeletedPaths(new Set());
  }, [summary]);

  const handleSelectTreeEntry = (entry: TreeEntryDto) => {
    const existing = allItems.find((i) => i.path === entry.path);
    if (existing) {
      setSelectedItem(existing);
      return;
    }
    setSelectedItem({
      id: -1 * (entry.nodeIdx + 1),
      path: entry.path,
      maskedPath: entry.path,
      itemType: entry.isDir ? "folded_dir" : "file",
      phase: "phase1",
      sizeBytes: entry.sizeBytes,
      ageDays: entry.ageDays,
      fileCount: entry.fileCount,
      topExtensions: entry.extension ? [entry.extension] : [],
      riskLevel: "İNCELE",
      importanceScore: 5,
      category: entry.isDir ? t("common.folder") : entry.extension ? entry.extension.toUpperCase() : t("common.file"),
      reasonTr: entry.isDir
        ? t("dash.treeDirReason", { count: entry.fileCount.toLocaleString(locale) })
        : t("dash.treeFileReason"),
      checkTipTr: "",
      priorityScore: 0,
      source: "local_fallback",
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDeletePath(deleteTarget.path);
      const removedPath = deleteTarget.path;
      setDeletedPaths((prev) => {
        const next = new Set(prev);
        next.add(removedPath);
        return next;
      });
      if (selectedItem?.path === removedPath) {
        setSelectedItem(null);
      }
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(String(err));
    } finally {
      setDeleting(false);
    }
  };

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
          case "recommended":
            return compareRecommended(a, b);
          case "size":
            return b.sizeBytes - a.sizeBytes;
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
    <div className="dashboard-shell">
      <section className="card summary-sticky">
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
                {t("dash.safeCleanable", { size: formatBytes(safeBytes) })}
              </span>
              <span style={{ fontSize: "13px", color: "var(--amber)", fontWeight: 500 }}>
                {t("dash.reviewable", { size: formatBytes(reviewBytes) })}
              </span>
              {dupWastedBytes > 0 && (
                <span style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                  {t("dash.duplicatesSize", { size: formatBytes(dupWastedBytes) })}
                </span>
              )}
            </div>
          </div>

          <div style={{ display: "flex", gap: "10px", alignItems: "center", position: "relative" }}>
            <div style={{ position: "relative" }}>
              <button className="btn" onClick={() => setExportOpen((o) => !o)}>
                <Download size={14} />
                <span>{t("dash.exportReport")}</span>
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
                    {t("dash.exportHtml")}
                  </button>
                  <button
                    className="btn"
                    style={{ border: "none", justifyContent: "flex-start" }}
                    onClick={() => {
                      setExportOpen(false);
                      onExport("markdown");
                    }}
                  >
                    {t("dash.exportMarkdown")}
                  </button>
                </div>
              )}
            </div>

            <button className="btn btn-primary btn-cta" onClick={onNewScan}>
              <Radar size={16} />
              <span>{t("dash.newScan")}</span>
            </button>
          </div>
        </div>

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

      {summary.tokenStats?.lastAiError &&
        summary.tokenStats.itemsSentToAi === 0 && (
          <div className="alert-error">
            {summary.tokenStats.lastAiError}
          </div>
        )}

      <section className="card workspace-card">
        <div className="tabs-bar" style={{ flexShrink: 0 }}>
          <div className="segmented">
            <button
              className={`tab-btn ${activeTab === "phase1" ? "active" : ""}`}
              onClick={() => setActiveTab("phase1")}
            >
              {t("dash.tab.large", { count: phase1Items.length })}
            </button>
            <button
              className={`tab-btn ${activeTab === "phase2" ? "active" : ""}`}
              onClick={() => setActiveTab("phase2")}
            >
              {t("dash.tab.small", { count: phase2Items.length })}
            </button>
            <button
              className={`tab-btn ${activeTab === "duplicates" ? "active" : ""}`}
              onClick={() => setActiveTab("duplicates")}
            >
              {t("dash.tab.duplicates", { count: duplicates.length })}
            </button>
            <button
              className={`tab-btn ${activeTab === "all_files" ? "active" : ""}`}
              onClick={() => setActiveTab("all_files")}
            >
              {t("dash.tab.allFiles")}
            </button>
          </div>
        </div>

        {activeTab === "duplicates" ? (
          <div
            className="scroll-pane"
            style={{ display: "flex", flexDirection: "column", gap: "10px" }}
          >
            {duplicates.length === 0 ? (
              <p style={{ color: "var(--text-secondary)", fontSize: "13px", padding: "12px 0" }}>
                {t("dash.noDuplicates")}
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
                      {t("dash.dupGroup", {
                        count: group.paths.length,
                        size: formatBytes(group.fileSize),
                      })}
                    </strong>
                    <span style={{ color: "var(--green)", fontWeight: 600 }}>
                      {t("dash.dupReclaim", { size: formatBytes(group.wastedBytes) })}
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
            <div className="filters-bar" style={{ flexShrink: 0 }}>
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
                  placeholder={t("dash.searchPlaceholder")}
                />
              </div>

              {activeTab !== "all_files" && (
                <>
                  <CustomSelect
                    minWidth={135}
                    value={riskFilter}
                    options={[
                      { value: "ALL", label: t("risk.all") },
                      { value: "GÜVENLİ", label: t("risk.safeLabel") },
                      { value: "İNCELE", label: t("risk.reviewLabel") },
                      { value: "DOKUNMA", label: t("risk.keepLabel") },
                    ]}
                    onChange={(val) => setRiskFilter(val as RiskLevel | "ALL")}
                  />

                  <CustomSelect
                    minWidth={170}
                    value={sortBy}
                    options={[
                      { value: "recommended", label: t("dash.sort.recommended") },
                      { value: "size", label: t("dash.sort.size") },
                      { value: "age", label: t("dash.sort.age") },
                    ]}
                    onChange={(val) => setSortBy(val as SortKey)}
                  />
                </>
              )}
            </div>

            <div className="split-layout">
              <div className="scroll-pane">
                {activeTab === "all_files" ? (
                  <AllFilesTreeView
                    deletedPaths={deletedPaths}
                    selectedPath={selectedItem?.path ?? null}
                    copiedPath={copiedPath}
                    searchQuery={search}
                    onSelectEntry={handleSelectTreeEntry}
                    onCopyPath={handleCopy}
                    onRevealPath={onRevealPath}
                  />
                ) : (
                  <FileTreeView
                    items={filteredItems}
                    selectedItemId={selectedItem?.id ?? null}
                    copiedPath={copiedPath}
                    onSelectItem={setSelectedItem}
                    onCopyPath={handleCopy}
                    onRevealPath={onRevealPath}
                  />
                )}
              </div>

              <aside className="detail-panel">
                {selectedItem ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "8px",
                        flexWrap: "wrap",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <span className={`risk-pill ${riskClass(selectedItem.riskLevel)}`}>
                          {translateRisk(selectedItem.riskLevel)}
                        </span>
                        {(selectedItem.source === "gemini_ai" ||
                          selectedItem.source === "cached") && (
                          <span className="tree-ai-tag">
                            <Sparkles size={10} />
                            <span>{t("common.ai")}</span>
                          </span>
                        )}
                      </div>
                      <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                        {translateCategory(selectedItem.category)} · {formatAge(selectedItem.ageDays)}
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

                    {selectedItem.checkTipTr.trim().length > 0 && (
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
                    )}

                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        className="btn"
                        style={{ flex: 1 }}
                        onClick={() => handleCopy(selectedItem.path)}
                      >
                        <Copy size={13} />
                        <span>{t("common.copy")}</span>
                      </button>
                      <button
                        className="btn btn-primary"
                        style={{ flex: 1 }}
                        onClick={() => onRevealPath(selectedItem.path)}
                      >
                        <FolderOpen size={13} />
                        <span>{t("common.openInFolder")}</span>
                      </button>
                    </div>

                    <button
                      className="btn btn-danger"
                      style={{ width: "100%" }}
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget(selectedItem);
                      }}
                    >
                      <Trash2 size={14} />
                      <span>{t("common.delete")}</span>
                    </button>
                  </div>
                ) : (
                  <p style={{ textAlign: "center", padding: "24px 8px", fontSize: "13px", color: "var(--text-muted)" }}>
                    {t("dash.selectForDetails")}
                  </p>
                )}
              </aside>
            </div>
          </>
        )}
      </section>

      {deleteTarget && (
        <ConfirmDeleteModal
          item={deleteTarget}
          deleting={deleting}
          errorMsg={deleteError}
          onConfirm={() => void handleConfirmDelete()}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
