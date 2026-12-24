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
  Gamepad2,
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

  if (item.itemType === "folded_dir") {
    if (cat.includes("derleme") || cat.includes("build")) {
      return {
        bg: "var(--icon-code-bg)",
        color: "var(--icon-code)",
        render: (px) => <FolderCode size={px} />,
      };
    }
    if (
      cat.includes("önbellek") ||
      cat.includes("cache") ||
      cat.includes("geçici") ||
      cat.includes("log")
    ) {
      return {
        bg: "var(--icon-cache-bg)",
        color: "var(--icon-cache)",
        render: (px) => <FolderCog size={px} />,
      };
    }
    if (cat.includes("arşiv")) {
      return {
        bg: "var(--icon-archive-bg)",
        color: "var(--icon-archive)",
        render: (px) => <FolderArchive size={px} />,
      };
    }
    return {
      bg: "var(--icon-folder-bg)",
      color: "var(--icon-folder)",
      render: (px) => <Folder size={px} />,
    };
  }

  // Oyun / Mod dosyaları
  if (cat.includes("oyun") || cat.includes("mod")) {
    return {
      bg: "var(--icon-audio-bg)",
      color: "var(--icon-audio)",
      render: (px) => <Gamepad2 size={px} />,
    };
  }

  // Arşivler
  if (
    ["zip", "rar", "7z", "tar", "gz", "tgz", "xz", "bz2", "zst"].includes(ext) ||
    cat.includes("arşiv")
  ) {
    return {
      bg: "var(--icon-archive-bg)",
      color: "var(--icon-archive)",
      render: (px) => <FileArchive size={px} />,
    };
  }

  if (["iso", "img", "dmg", "vhd", "vhdx", "vdi", "qcow2"].includes(ext)) {
    return {
      bg: "var(--icon-installer-bg)",
      color: "var(--icon-installer)",
      render: (px) => <Disc3 size={px} />,
    };
  }

  if (
    ["exe", "msi", "deb", "rpm", "appimage", "pkg", "apk"].includes(ext) ||
    cat.includes("kurulum")
  ) {
    return {
      bg: "var(--icon-installer-bg)",
      color: "var(--icon-installer)",
      render: (px) => <Package size={px} />,
    };
  }

  if (["mp4", "mkv", "mov", "avi", "webm", "wmv", "flv", "m4v"].includes(ext)) {
    return {
      bg: "var(--icon-media-bg)",
      color: "var(--icon-media)",
      render: (px) => <Film size={px} />,
    };
  }

  if (["mp3", "wav", "flac", "ogg", "m4a", "aac", "opus"].includes(ext)) {
    return {
      bg: "var(--icon-audio-bg)",
      color: "var(--icon-audio)",
      render: (px) => <Music size={px} />,
    };
  }

  if (
    ["png", "jpg", "jpeg", "webp", "gif", "svg", "bmp", "psd", "raw", "heic"].includes(ext)
  ) {
    return {
      bg: "var(--icon-image-bg)",
      color: "var(--icon-image)",
      render: (px) => <Image size={px} />,
    };
  }

  if (
    ["log", "tmp", "dmp", "bak", "old", "crdownload", "part"].includes(ext) ||
    cat.includes("log") ||
    cat.includes("geçici")
  ) {
    return {
      bg: "var(--icon-cache-bg)",
      color: "var(--icon-cache)",
      render: (px) => <ScrollText size={px} />,
    };
  }

  if (["db", "sqlite", "sqlite3", "sql", "parquet", "mdb"].includes(ext)) {
    return {
      bg: "var(--icon-db-bg)",
      color: "var(--icon-db)",
      render: (px) => <Database size={px} />,
    };
  }

  if (
    ["js", "ts", "tsx", "jsx", "rs", "py", "go", "java", "cpp", "c", "json", "yaml", "toml"].includes(ext)
  ) {
    return {
      bg: "var(--icon-code-bg)",
      color: "var(--icon-code)",
      render: (px) => <FileCode size={px} />,
    };
  }

  if (
    ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "md", "rtf", "odt"].includes(ext) ||
    cat.includes("belge")
  ) {
    return {
      bg: "var(--icon-doc-bg)",
      color: "var(--icon-doc)",
      render: (px) => <FileText size={px} />,
    };
  }

  return {
    bg: "var(--icon-default-bg)",
    color: "var(--icon-default)",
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
