import { useMemo, useState } from "react";
import {
  Check,
  ChevronRight,
  Copy,
  Folder,
  FolderOpen,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useI18n } from "../../i18n";
import type { TranslationKey } from "../../i18n/en";
import type { RiskLevel, ScoredItem } from "../../types";
import { formatBytes } from "../../utils/format";
import { ItemIcon } from "../common/ItemIcon";

interface FileTreeViewProps {
  items: ScoredItem[];
  selectedItemId: number | null;
  copiedPath: string | null;
  onSelectItem: (item: ScoredItem) => void;
  onCopyPath: (path: string) => void;
  onRevealPath: (path: string) => void;
}

type GroupKey = "safe" | "review" | "keep";

interface FolderBranch {
  kind: "folder";
  key: string;
  folderName: string;
  parentPath: string;
  totalBytes: number;
  items: ScoredItem[];
}

interface LeafBranch {
  kind: "leaf";
  item: ScoredItem;
}

type TreeBranch = FolderBranch | LeafBranch;

interface CategoryBranch {
  key: string;
  category: string;
  sampleItem: ScoredItem;
  totalBytes: number;
  itemCount: number;
  branches: TreeBranch[];
}

interface PriorityGroup {
  key: GroupKey;
  title: string;
  subtitle: string;
  accentVar: string;
  totalBytes: number;
  itemCount: number;
  categories: CategoryBranch[];
}

function splitPath(fullPath: string): { name: string; parent: string } {
  const normalized = fullPath.replace(/\\/g, "/").replace(/\/+$/, "");
  const idx = normalized.lastIndexOf("/");
  if (idx <= 0) return { name: fullPath, parent: "" };
  return { name: normalized.slice(idx + 1), parent: normalized.slice(0, idx) };
}

function classifyGroup(item: ScoredItem): GroupKey {
  if (item.riskLevel === "GÜVENLİ") return "safe";
  if (item.riskLevel === "DOKUNMA") return "keep";
  return "review";
}

function buildFolderBranches(
  prefixKey: string,
  catItems: ScoredItem[],
): TreeBranch[] {
  const byParent = new Map<string, ScoredItem[]>();
  for (const item of catItems) {
    const { parent } = splitPath(item.path);
    const key = parent || "__root__";
    const list = byParent.get(key) ?? [];
    list.push(item);
    byParent.set(key, list);
  }

  const branches: TreeBranch[] = [];
  for (const [parentPath, list] of byParent.entries()) {
    list.sort((a, b) => b.sizeBytes - a.sizeBytes);
    if (list.length >= 2 && parentPath !== "__root__") {
      const folderName =
        parentPath.slice(parentPath.lastIndexOf("/") + 1) || parentPath;
      const totalBytes = list.reduce((sum, i) => sum + i.sizeBytes, 0);
      branches.push({
        kind: "folder",
        key: `${prefixKey}::${parentPath}`,
        folderName,
        parentPath,
        totalBytes,
        items: list,
      });
    } else {
      for (const item of list) {
        branches.push({ kind: "leaf", item });
      }
    }
  }

  branches.sort((a, b) => {
    const sizeA = a.kind === "folder" ? a.totalBytes : a.item.sizeBytes;
    const sizeB = b.kind === "folder" ? b.totalBytes : b.item.sizeBytes;
    return sizeB - sizeA;
  });

  return branches;
}

function buildCategories(
  groupKey: GroupKey,
  groupItems: ScoredItem[],
  translateCategory: (cat: string) => string,
): CategoryBranch[] {
  const byCategory = new Map<string, ScoredItem[]>();
  for (const item of groupItems) {
    const cat = translateCategory(item.category);
    const list = byCategory.get(cat) ?? [];
    list.push(item);
    byCategory.set(cat, list);
  }

  const categories: CategoryBranch[] = [];
  for (const [category, list] of byCategory.entries()) {
    list.sort((a, b) => b.sizeBytes - a.sizeBytes);
    const totalBytes = list.reduce((sum, i) => sum + i.sizeBytes, 0);
    const catKey = `${groupKey}::cat::${category}`;
    categories.push({
      key: catKey,
      category,
      sampleItem: list[0],
      totalBytes,
      itemCount: list.length,
      branches: buildFolderBranches(catKey, list),
    });
  }

  categories.sort((a, b) => b.totalBytes - a.totalBytes);
  return categories;
}

const GROUP_META: Record<
  GroupKey,
  { titleKey: TranslationKey; subtitleKey: TranslationKey; accentVar: string; icon: React.ReactNode }
> = {
  safe: {
    titleKey: "tree.safe.title",
    subtitleKey: "tree.safe.subtitle",
    accentVar: "var(--green)",
    icon: <ShieldCheck size={17} />,
  },
  review: {
    titleKey: "tree.review.title",
    subtitleKey: "tree.review.subtitle",
    accentVar: "var(--amber)",
    icon: <Sparkles size={17} />,
  },
  keep: {
    titleKey: "tree.keep.title",
    subtitleKey: "tree.keep.subtitle",
    accentVar: "var(--red)",
    icon: <ShieldAlert size={17} />,
  },
};

export function FileTreeView({
  items,
  selectedItemId,
  copiedPath,
  onSelectItem,
  onCopyPath,
  onRevealPath,
}: FileTreeViewProps) {
  const { t, translateCategory } = useI18n();
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({});
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({});

  const groups: PriorityGroup[] = useMemo(() => {
    const buckets: Record<GroupKey, ScoredItem[]> = {
      safe: [],
      review: [],
      keep: [],
    };
    for (const item of items) {
      buckets[classifyGroup(item)].push(item);
    }

    const order: GroupKey[] = ["safe", "review", "keep"];
    return order
      .filter((k) => buckets[k].length > 0)
      .map((k) => {
        const list = buckets[k];
        const totalBytes = list.reduce((acc, i) => acc + i.sizeBytes, 0);
        return {
          key: k,
          title: t(GROUP_META[k].titleKey),
          subtitle: t(GROUP_META[k].subtitleKey),
          accentVar: GROUP_META[k].accentVar,
          totalBytes,
          itemCount: list.length,
          categories: buildCategories(k, list, translateCategory),
        };
      });
  }, [items, t, translateCategory]);

  const grandTotalBytes = useMemo(
    () => Math.max(1, groups.reduce((acc, g) => acc + g.totalBytes, 0)),
    [groups],
  );

  const toggleGroup = (key: GroupKey) =>
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  const toggleCategory = (key: string) =>
    setOpenCategories((prev) => ({ ...prev, [key]: !prev[key] }));
  const toggleFolder = (key: string) =>
    setOpenFolders((prev) => ({ ...prev, [key]: !prev[key] }));

  const renderLeafRow = (
    item: ScoredItem,
    maxBytes: number,
    nested: boolean,
  ) => {
    const { name, parent } = splitPath(item.path);
    const isSelected = selectedItemId === item.id;
    const barPct = Math.max(
      3,
      Math.min(100, (item.sizeBytes / Math.max(1, maxBytes)) * 100),
    );
    const isAiAnalyzed = item.source === "gemini_ai" || item.source === "cached";

    return (
      <div
        key={item.id}
        className={`tree-leaf ${isSelected ? "selected" : ""} ${nested ? "nested" : ""}`}
        onClick={() => onSelectItem(item)}
      >
        <ItemIcon item={item} size="sm" />

        <div className="tree-leaf-main">
          <div className="tree-leaf-top">
            <span className="tree-leaf-name" title={item.path}>
              {name}
            </span>
            {isAiAnalyzed && (
              <span className="tree-ai-tag" title={t("tree.aiAnalyzed")}>
                <Sparkles size={10} />
                <span>{t("common.ai")}</span>
              </span>
            )}
          </div>
          {!nested && parent && (
            <span className="tree-leaf-sub mono" title={parent}>
              {parent}
            </span>
          )}
          <div className="tree-mini-bar">
            <div
              className="tree-mini-bar-fill"
              style={{
                width: `${barPct}%`,
                background: riskAccent(item.riskLevel),
              }}
            />
          </div>
        </div>

        <div className="tree-leaf-right">
          <span className="mono tree-size">{formatBytes(item.sizeBytes)}</span>
          <div className="tree-actions" onClick={(e) => e.stopPropagation()}>
            <button
              className="btn btn-sm"
              title={t("common.copyPath")}
              onClick={() => onCopyPath(item.path)}
            >
              {copiedPath === item.path ? (
                <Check size={12} color="var(--green)" />
              ) : (
                <Copy size={12} />
              )}
            </button>
            <button
              className="btn btn-sm"
              title={t("common.openInFolder")}
              onClick={() => onRevealPath(item.path)}
            >
              <FolderOpen size={12} />
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (groups.length === 0) {
    return <div className="tree-empty">{t("tree.empty")}</div>;
  }

  return (
    <div className="tree-root">
      {groups.map((group) => {
        const isOpen = Boolean(openGroups[group.key]);
        const groupPct = Math.max(
          4,
          Math.min(100, (group.totalBytes / grandTotalBytes) * 100),
        );
        const maxCatBytes = group.categories[0]?.totalBytes ?? 1;

        return (
          <div key={group.key} className={`tree-group ${isOpen ? "open" : ""}`}>
            <button
              type="button"
              className="tree-group-header"
              onClick={() => toggleGroup(group.key)}
            >
              <div className="tree-group-left">
                <ChevronRight
                  size={16}
                  className={`tree-chevron ${isOpen ? "rotated" : ""}`}
                />
                <span
                  className="tree-group-icon"
                  style={{
                    color: group.accentVar,
                    background: `color-mix(in srgb, ${group.accentVar} 14%, transparent)`,
                  }}
                >
                  {GROUP_META[group.key].icon}
                </span>
                <div className="tree-group-text">
                  <span className="tree-group-title">{group.title}</span>
                  <span className="tree-group-sub">
                    {t("tree.groupMeta", {
                      items: group.itemCount,
                      categories: group.categories.length,
                    })}
                  </span>
                </div>
              </div>

              <div className="tree-group-right">
                <span
                  className="mono tree-group-size"
                  style={{ color: group.accentVar }}
                >
                  {formatBytes(group.totalBytes)}
                </span>
                <div className="tree-group-bar">
                  <div
                    className="tree-group-bar-fill"
                    style={{
                      width: `${groupPct}%`,
                      background: group.accentVar,
                    }}
                  />
                </div>
              </div>
            </button>

            {isOpen && (
              <div className="tree-children">
                {group.categories.map((cat) => {
                  const catOpen = Boolean(openCategories[cat.key]);
                  const catPct = Math.max(
                    4,
                    Math.min(100, (cat.totalBytes / Math.max(1, maxCatBytes)) * 100),
                  );
                  const maxBranchBytes =
                    cat.branches[0]?.kind === "folder"
                      ? cat.branches[0].totalBytes
                      : (cat.branches[0]?.item.sizeBytes ?? 1);

                  return (
                    <div key={cat.key} className="tree-folder-block">
                      <button
                        type="button"
                        className="tree-folder-row"
                        onClick={() => toggleCategory(cat.key)}
                      >
                        <ChevronRight
                          size={14}
                          className={`tree-chevron ${catOpen ? "rotated" : ""}`}
                        />
                        <ItemIcon item={cat.sampleItem} size="sm" />
                        <div className="tree-leaf-main">
                          <div className="tree-leaf-top">
                            <span className="tree-leaf-name">{cat.category}</span>
                            <span
                              className="chip"
                              style={{ fontSize: "11px", padding: "1px 7px" }}
                            >
                              {t("tree.itemCount", { count: cat.itemCount })}
                            </span>
                          </div>
                          <div className="tree-mini-bar">
                            <div
                              className="tree-mini-bar-fill"
                              style={{
                                width: `${catPct}%`,
                                background: group.accentVar,
                              }}
                            />
                          </div>
                        </div>
                        <span className="mono tree-size">
                          {formatBytes(cat.totalBytes)}
                        </span>
                      </button>

                      {catOpen && (
                        <div className="tree-subchildren">
                          {cat.branches.map((branch) => {
                            if (branch.kind === "leaf") {
                              return renderLeafRow(branch.item, maxBranchBytes, false);
                            }

                            const folderOpen = Boolean(openFolders[branch.key]);
                            const folderPct = Math.max(
                              4,
                              Math.min(
                                100,
                                (branch.totalBytes / Math.max(1, maxBranchBytes)) * 100,
                              ),
                            );
                            const maxChildBytes = branch.items[0]?.sizeBytes ?? 1;

                            return (
                              <div key={branch.key} className="tree-folder-block">
                                <button
                                  type="button"
                                  className="tree-folder-row"
                                  onClick={() => toggleFolder(branch.key)}
                                >
                                  <ChevronRight
                                    size={14}
                                    className={`tree-chevron ${folderOpen ? "rotated" : ""}`}
                                  />
                                  <span
                                    className="tree-folder-icon"
                                    style={{
                                      color: group.accentVar,
                                      background: `color-mix(in srgb, ${group.accentVar} 14%, transparent)`,
                                    }}
                                  >
                                    <Folder size={15} />
                                  </span>
                                  <div className="tree-leaf-main">
                                    <div className="tree-leaf-top">
                                      <span
                                        className="tree-leaf-name"
                                        title={branch.parentPath}
                                      >
                                        {branch.folderName}
                                      </span>
                                      <span
                                        className="chip"
                                        style={{ fontSize: "11px", padding: "1px 7px" }}
                                      >
                                        {t("tree.fileCount", { count: branch.items.length })}
                                      </span>
                                    </div>
                                    <span
                                      className="tree-leaf-sub mono"
                                      title={branch.parentPath}
                                    >
                                      {branch.parentPath}
                                    </span>
                                    <div className="tree-mini-bar">
                                      <div
                                        className="tree-mini-bar-fill"
                                        style={{
                                          width: `${folderPct}%`,
                                          background: group.accentVar,
                                        }}
                                      />
                                    </div>
                                  </div>
                                  <span className="mono tree-size">
                                    {formatBytes(branch.totalBytes)}
                                  </span>
                                </button>

                                {folderOpen && (
                                  <div className="tree-subchildren">
                                    {branch.items.map((child) =>
                                      renderLeafRow(child, maxChildBytes, true),
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function riskAccent(risk: RiskLevel): string {
  if (risk === "GÜVENLİ") return "var(--green)";
  if (risk === "İNCELE") return "var(--amber)";
  return "var(--red)";
}
