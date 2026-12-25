import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";
import { useI18n } from "../../i18n";

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface CustomSelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchable?: boolean;
  minWidth?: number;
  fullWidth?: boolean;
}

export function CustomSelect({
  value,
  options,
  onChange,
  placeholder,
  searchable,
  minWidth,
  fullWidth = false,
}: CustomSelectProps) {
  const { t } = useI18n();
  const resolvedPlaceholder = placeholder ?? t("common.select");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    width: number;
    openUp: boolean;
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value],
  );

  const showSearch = searchable ?? options.length > 8;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q) ||
        (o.hint?.toLowerCase().includes(q) ?? false),
    );
  }, [options, query]);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 240 && rect.top > spaceBelow;
    setMenuPos({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left: rect.left,
      width: Math.max(rect.width, 180),
      openUp,
    });
  };

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    updatePosition();
    if (showSearch) {
      setTimeout(() => searchRef.current?.focus(), 20);
    }

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onScrollOrResize = () => updatePosition();

    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, [open, showSearch]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`cselect-trigger ${open ? "open" : ""}`}
        style={{
          width: fullWidth ? "100%" : undefined,
          minWidth: minWidth ? `${minWidth}px` : undefined,
        }}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="cselect-value">
          {selected ? selected.label : resolvedPlaceholder}
        </span>
        <ChevronDown
          size={15}
          className={`cselect-chevron ${open ? "rotated" : ""}`}
        />
      </button>

      {open &&
        menuPos &&
        createPortal(
          <div
            ref={menuRef}
            className={`cselect-menu ${menuPos.openUp ? "open-up" : ""}`}
            style={{
              top: menuPos.openUp ? undefined : menuPos.top,
              bottom: menuPos.openUp
                ? window.innerHeight - menuPos.top
                : undefined,
              left: Math.min(menuPos.left, window.innerWidth - menuPos.width - 12),
              width: menuPos.width,
            }}
          >
            {showSearch && (
              <div className="cselect-search-wrap">
                <Search size={13} color="var(--text-muted)" />
                <input
                  ref={searchRef}
                  type="text"
                  className="cselect-search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("common.search")}
                />
              </div>
            )}

            <div className="cselect-list">
              {filtered.length === 0 ? (
                <div className="cselect-empty">{t("common.noResults")}</div>
              ) : (
                filtered.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className={`cselect-option ${isSelected ? "selected" : ""}`}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                    >
                      <span className="cselect-option-text">
                        <span className="cselect-option-label">{opt.label}</span>
                        {opt.hint && (
                          <span className="cselect-option-hint">{opt.hint}</span>
                        )}
                      </span>
                      {isSelected && <Check size={14} className="cselect-check" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
