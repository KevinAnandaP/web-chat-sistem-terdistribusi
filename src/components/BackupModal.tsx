"use client";

import { useCallback, useEffect, useState } from "react";
import { X, HardDrive, Upload, RotateCcw, RefreshCw } from "lucide-react";

interface BackupMeta {
  configured: boolean;
  online: boolean;
  exists: boolean;
  backedUpAt: string | null;
  messageCount: number;
  sizeBytes: number;
}

interface BackupModalProps {
  username: string;
  timezone?: string;
  onClose: () => void;
  onRestored: () => void;
}

function formatDateTime(iso: string | null, tz?: string) {
  if (!iso) return "Belum pernah";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZone: tz || undefined,
    }).format(d);
  } catch {
    return d.toLocaleString("id-ID");
  }
}

function formatSize(bytes: number) {
  if (bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function BackupModal({
  username,
  timezone,
  onClose,
  onRestored,
}: BackupModalProps) {
  const [meta, setMeta] = useState<BackupMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<"backup" | "restore" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadMeta = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/backup", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal memuat status cadangan.");
        return;
      }
      setMeta(data);
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  async function handleBackup() {
    setBusy("backup");
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/backup", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal mencadangkan chat.");
        return;
      }
      setNotice(
        `Cadangan berhasil disimpan (${data.messageCount} pesan, ${formatSize(data.sizeBytes)}).`
      );
      await loadMeta();
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setBusy(null);
    }
  }

  async function handleRestore() {
    setBusy("restore");
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/backup/restore", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal memulihkan chat.");
        return;
      }
      const extra =
        data.skippedMessages > 0
          ? ` (${data.skippedMessages} dilewati karena kontak belum terdaftar)`
          : "";
      setNotice(
        `Pemulihan selesai: ${data.restoredMessages} pesan dipulihkan dari ${data.totalInBackup} pesan cadangan${extra}.`
      );
      onRestored();
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setBusy(null);
    }
  }

  const storageReady = Boolean(meta?.configured && meta?.online);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
      <div className="w-full max-w-md rounded-2xl border border-[#222e35] bg-[#111b21] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#222e35] bg-[#202c33] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-5 w-5 text-[#00a884]" />
            <div>
              <h2 className="text-base font-semibold text-[#e9edef]">
                Cadangan Chat
              </h2>
              <p className="text-xs text-[#8696a0]">@{username}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#8696a0] hover:bg-[#2a3942] hover:text-[#e9edef]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-lg border border-[#00a884]/40 bg-[#00a884]/10 px-3 py-2 text-sm text-[#06cf9c]">
              {notice}
            </div>
          )}

          <div className="rounded-xl border border-[#222e35] bg-[#0b141a] p-4 space-y-2.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#8696a0]">Backup Storage</span>
              <div className="flex items-center gap-2">
                {loading ? (
                  <span className="text-xs text-[#8696a0]">Memeriksa...</span>
                ) : storageReady ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#00a884]/15 px-2.5 py-0.5 text-xs font-medium text-[#06cf9c]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#06cf9c]" />
                    Terhubung
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 px-2.5 py-0.5 text-xs font-medium text-red-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
                    {meta?.configured ? "Offline" : "Belum diatur"}
                  </span>
                )}
                <button
                  type="button"
                  onClick={loadMeta}
                  disabled={loading || busy !== null}
                  className="rounded p-1 text-[#8696a0] hover:bg-[#202c33] hover:text-[#e9edef] disabled:opacity-40"
                  title="Muat ulang status"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[#222e35] pt-2.5">
              <span className="text-xs text-[#8696a0]">Terakhir dicadangkan</span>
              <span className="text-xs font-medium text-[#e9edef]">
                {loading ? "..." : formatDateTime(meta?.backedUpAt ?? null, timezone)}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs text-[#8696a0]">Jumlah pesan</span>
              <span className="text-xs font-medium text-[#e9edef]">
                {loading ? "..." : `${meta?.messageCount ?? 0} pesan`}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs text-[#8696a0]">Ukuran cadangan</span>
              <span className="text-xs font-medium text-[#e9edef]">
                {loading ? "..." : formatSize(meta?.sizeBytes ?? 0)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={handleBackup}
              disabled={!storageReady || busy !== null}
              className="flex items-center justify-center gap-2 rounded-lg bg-[#00a884] px-4 py-2.5 text-sm font-semibold text-[#0b141a] transition hover:bg-[#06cf9c] disabled:opacity-40"
            >
              <Upload className="h-4 w-4" />
              {busy === "backup" ? "Mencadangkan..." : "Cadangkan"}
            </button>

            <button
              type="button"
              onClick={handleRestore}
              disabled={!storageReady || !meta?.exists || busy !== null}
              className="flex items-center justify-center gap-2 rounded-lg border border-[#2a3942] bg-[#202c33] px-4 py-2.5 text-sm font-semibold text-[#e9edef] transition hover:bg-[#2a3942] disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4" />
              {busy === "restore" ? "Memulihkan..." : "Pulihkan"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
