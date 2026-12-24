import {
  Database,
  Disc3,
  File,
  FileArchive,
  FileCode,
  FileText,
  Film,
  Folder,
  FolderArchive,
  FolderCode,
  FolderCog,
  Image,
  Music,
  Package,
  ScrollText,
} from "lucide-react";
import type { ScoredItem } from "../../types";

interface ItemIconProps {
  item: Pick<ScoredItem, "path" | "itemType" | "category" | "topExtensions">;
  size?: "sm" | "lg";
}

interface IconStyle {
  bg: string;
  color: string;
  render: (px: number) => React.ReactNode;
}

function getExtension(item: ItemIconProps["item"]): string {
  const fromTop = item.topExtensions[0]?.split(":")[0]?.toLowerCase();
  if (fromTop) return fromTop;
  const normalized = item.path.replace(/\\/g, "/");
  const base = normalized.slice(normalized.lastIndexOf("/") + 1);
  const dot = base.lastIndexOf(".");
  if (dot > 0 && dot < base.length - 1) {
    return base.slice(dot + 1).toLowerCase();
  }
  return "";
}

function resolveIcon(item: ItemIconProps["item"]): IconStyle {
  const cat = item.category.toLowerCase();
  const ext = getExtension(item);

  // Katlanmış klasörler
  if (item.itemType === "folded_dir") {
    if (cat.includes("derleme") || cat.includes("build")) {
      return {
        bg: "rgba(59, 130, 246, 0.14)",
        color: "#60a5fa",
        render: (px) => <FolderCode size={px} />,
      };
    }
    if (cat.includes("önbellek") || cat.includes("cache") || cat.includes("geçici") || cat.includes("log")) {
      return {
        bg: "rgba(52, 211, 153, 0.14)",
        color: "var(--green)",
        render: (px) => <FolderCog size={px} />,
      };
    }
    if (cat.includes("arşiv")) {
      return {
        bg: "rgba(245, 158, 11, 0.14)",
        color: "var(--amber)",
        render: (px) => <FolderArchive size={px} />,
      };
    }
    return {
      bg: "rgba(148, 163, 184, 0.14)",
      color: "var(--text-secondary)",
      render: (px) => <Folder size={px} />,
    };
  }

  // Arşivler
  if (
    ["zip", "rar", "7z", "tar", "gz", "tgz", "xz", "bz2", "zst"].includes(ext) ||
    cat.includes("arşiv")
  ) {
    return {
      bg: "rgba(245, 158, 11, 0.15)",
      color: "var(--amber)",
      render: (px) => <FileArchive size={px} />,
    };
  }

  // Disk kalıpları (.iso / .img / .dmg)
  if (["iso", "img", "dmg", "vhd", "vhdx", "vdi", "qcow2"].includes(ext)) {
    return {
      bg: "rgba(99, 102, 241, 0.15)",
      color: "#818cf8",
      render: (px) => <Disc3 size={px} />,
    };
  }

  // Kurulum paketleri
  if (
    ["exe", "msi", "deb", "rpm", "appimage", "pkg", "apk"].includes(ext) ||
    cat.includes("kurulum")
  ) {
    return {
      bg: "rgba(59, 130, 246, 0.15)",
      color: "#60a5fa",
      render: (px) => <Package size={px} />,
    };
  }

  // Video
  if (["mp4", "mkv", "mov", "avi", "webm", "wmv", "flv", "m4v"].includes(ext)) {
    return {
      bg: "rgba(244, 63, 94, 0.14)",
      color: "#fb7185",
      render: (px) => <Film size={px} />,
    };
  }

  // Ses / Müzik
  if (["mp3", "wav", "flac", "ogg", "m4a", "aac", "opus"].includes(ext)) {
    return {
      bg: "rgba(168, 85, 247, 0.14)",
      color: "#c084fc",
      render: (px) => <Music size={px} />,
    };
  }

  // Görsel
  if (["png", "jpg", "jpeg", "webp", "gif", "svg", "bmp", "psd", "raw", "heic"].includes(ext)) {
    return {
      bg: "rgba(20, 184, 166, 0.15)",
      color: "#2dd4bf",
      render: (px) => <Image size={px} />,
    };
  }

  // Log / Geçici / Dump
  if (
    ["log", "tmp", "dmp", "bak", "old", "crdownload", "part"].includes(ext) ||
    cat.includes("log") ||
    cat.includes("geçici")
  ) {
    return {
      bg: "rgba(52, 211, 153, 0.14)",
      color: "var(--green)",
      render: (px) => <ScrollText size={px} />,
    };
  }

  // Veritabanı
  if (["db", "sqlite", "sqlite3", "sql", "parquet", "mdb"].includes(ext)) {
    return {
      bg: "rgba(14, 165, 233, 0.15)",
      color: "#38bdf8",
      render: (px) => <Database size={px} />,
    };
  }

  // Kod dosyaları
  if (["js", "ts", "tsx", "jsx", "rs", "py", "go", "java", "cpp", "c", "json", "yaml", "toml"].includes(ext)) {
    return {
      bg: "rgba(59, 130, 246, 0.14)",
      color: "#60a5fa",
      render: (px) => <FileCode size={px} />,
    };
  }

  // Belgeler
  if (
    ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "md", "rtf", "odt"].includes(ext) ||
    cat.includes("belge")
  ) {
    return {
      bg: "rgba(56, 189, 248, 0.14)",
      color: "#38bdf8",
      render: (px) => <FileText size={px} />,
    };
  }

  return {
    bg: "rgba(148, 163, 184, 0.14)",
    color: "var(--text-secondary)",
    render: (px) => <File size={px} />,
  };
}

export function ItemIcon({ item, size = "sm" }: ItemIconProps) {
  const style = resolveIcon(item);
  const boxSize = size === "lg" ? 52 : 34;
  const iconPx = size === "lg" ? 26 : 17;
  const radius = size === "lg" ? 16 : 10;

  return (
    <span
      style={{
        width: boxSize,
        height: boxSize,
        borderRadius: radius,
        background: style.bg,
        color: style.color,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      {style.render(iconPx)}
    </span>
  );
}
