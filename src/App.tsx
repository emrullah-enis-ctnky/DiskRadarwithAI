import { useEffect, useState } from "react";
import { ShieldCheck, Radar } from "lucide-react";
import { pingBackend } from "./services/tauri";
import type { AppInfo } from "./types";

export default function App() {
  const [info, setInfo] = useState<AppInfo | null>(null);

  useEffect(() => {
    void pingBackend().then(setInfo);
  }, []);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <Radar size={22} color="#22d3ee" />
          <span>DiskRadar AI</span>
        </div>
        <div className="badge-readonly">
          <ShieldCheck size={14} />
          <span>Salt Okunur Mod (v1)</span>
        </div>
      </header>
      <main className="main-container">
        <section className="card">
          <h1 style={{ fontSize: "20px", marginBottom: "8px" }}>
            Altyapı Hazır
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: "14px" }}>
            {info
              ? `${info.name} v${info.version} — ${info.mode}`
              : "Backend bağlantısı kontrol ediliyor..."}
          </p>
        </section>
      </main>
    </div>
  );
}
