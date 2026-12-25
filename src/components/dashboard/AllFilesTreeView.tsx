import { useEffect, useState } from "react";
import { Check, ChevronRight, Copy, FolderOpen } from "lucide-react";
import { useI18n } from "../../i18n";
import { listTreeChildren } from "../../services/tauri";
import type { ScoredItem, TreeEntryDto } from "../../types";
import { formatBytes } from "../../utils/format";
import { ItemIcon } from "../common/ItemIcon";

interface AllFilesTreeViewProps {
  deletedPaths: Set<string>;
  selectedPath: string | null;
  copiedPath: string | null;
  searchQuery: string;
  onSelectEntry: (entry: TreeEntryDto) => void;
  onCopyPath: (path: string) => void;
  onRevealPath: (path: string) => void;
}

function entryToIconProps(
  entry: TreeEntryDto,
): Pick<ScoredItem, "path" | "itemType" | "category" | "topExtensions"> {
  return {
    path: entry.path,
    itemType: entry.isDir ? "folded_dir" : "file",
    category: entry.isDir ? "Klasör" : "",
    topExtensions: entry.extension ? [entry.extension] : [],
  };
}

export function AllFilesTreeView({
  deletedPaths,
  selectedPath,
  copiedPath,
  searchQuery,
  onSelectEntry,
  onCopyPath,
  onRevealPath,
}: AllFilesTreeViewProps) {
  const { t, locale } = useI18n();
  const [childrenMap, setChildrenMap] = useState<Record<number, TreeEntryDto[]>>({});
  const [openNodes, setOpenNodes] = useState<Record<number, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setErrorMsg(null);
    void listTreeChildren(0)
      .then((list) => {
        if (active) setChildrenMap({ 0: list });
      })
      .catch((err) => {
        if (active) setErrorMsg(String(err));
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleDir = async (entry: TreeEntryDto) => {
    const isOpen = Boolean(openNodes[entry.nodeIdx]);
    if (isOpen) {
      setOpenNodes((prev) => ({ ...prev, [entry.nodeIdx]: false }));
      return;
    }

    if (!childrenMap[entry.nodeIdx]) {
      try {
        const kids = await listTreeChildren(entry.nodeIdx);
        setChildrenMap((prev) => ({ ...prev, [entry.nodeIdx]: kids }));
      } catch (err) {
        setErrorMsg(String(err));
        return;
      }
    }
    setOpenNodes((prev) => ({ ...prev, [entry.nodeIdx]: true }));
  };

  const q = searchQuery.trim().toLowerCase();

  const renderLevel = (parentIdx: number, depth: number) => {
    const raw = childrenMap[parentIdx] ?? [];
    const visible = raw.filter((entry) => {
      if (deletedPaths.has(entry.path)) return false;
      if (depth === 0 && q) {
        return (
          entry.name.toLowerCase().includes(q) ||
          entry.path.toLowerCase().includes(q)
        );
      }
      return true;
    });

    if (visible.length === 0) {
      if (depth === 0) {
        return (
          <div className="tree-empty">
            {errorMsg ?? t("tree.allEmpty")}
          </div>
        );
      }
      return null;
    }

    const maxBytes = visible[0]?.sizeBytes || 1;

    return visible.map((entry) => {
      const isOpen = Boolean(openNodes[entry.nodeIdx]);
      const isSelected = selectedPath === entry.path;
      const barPct = Math.max(
        3,
        Math.min(100, (entry.sizeBytes / Math.max(1, maxBytes)) * 100),
      );

      return (
        <div key={entry.nodeIdx} className="tree-folder-block">
          <div
            className={`tree-leaf ${isSelected ? "selected" : ""}`}
            onClick={() => onSelectEntry(entry)}
          >
            {entry.isDir ? (
              <button
                type="button"
                className="btn btn-sm"
                style={{
                  border: "none",
                  background: "transparent",
                  padding: "4px",
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  void toggleDir(entry);
                }}
                aria-label={t("tree.toggleFolder")}
              >
                <ChevronRight
                  size={15}
                  className={`tree-chevron ${isOpen ? "rotated" : ""}`}
                />
              </button>
            ) : (
              <span style={{ width: "23px", flexShrink: 0 }} />
            )}

            <ItemIcon item={entryToIconProps(entry)} size="sm" />

            <div className="tree-leaf-main">
              <div className="tree-leaf-top">
                <span className="tree-leaf-name" title={entry.path}>
                  {entry.name}
                </span>
                {entry.isDir && entry.fileCount > 0 && (
                  <span className="chip" style={{ fontSize: "11px", padding: "1px 7px" }}>
                    {t("tree.fileCount", { count: entry.fileCount.toLocaleString(locale) })}
                  </span>
                )}
              </div>
              <div className="tree-mini-bar">
                <div
                  className="tree-mini-bar-fill"
                  style={{
                    width: `${barPct}%`,
                    background: "var(--accent)",
                  }}
                />
              </div>
            </div>

            <div className="tree-leaf-right">
              <span className="mono tree-size">{formatBytes(entry.sizeBytes)}</span>
              <div className="tree-actions" onClick={(e) => e.stopPropagation()}>
                <button
                  className="btn btn-sm"
                  title={t("common.copyPath")}
                  onClick={() => onCopyPath(entry.path)}
                >
                  {copiedPath === entry.path ? (
                    <Check size={12} color="var(--green)" />
                  ) : (
                    <Copy size={12} />
                  )}
                </button>
                <button
                  className="btn btn-sm"
                  title={t("common.openInFolder")}
                  onClick={() => onRevealPath(entry.path)}
                >
                  <FolderOpen size={12} />
                </button>
              </div>
            </div>
          </div>

          {entry.isDir && isOpen && (
            <div className="tree-subchildren">
              {renderLevel(entry.nodeIdx, depth + 1)}
            </div>
          )}
        </div>
      );
    });
  };

  return <div className="tree-root">{renderLevel(0, 0)}</div>;
}
