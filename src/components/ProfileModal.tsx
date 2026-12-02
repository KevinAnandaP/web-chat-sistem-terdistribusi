"use client";

import { FormEvent, useState } from "react";
import { X, Lock, ShieldCheck, Save } from "lucide-react";

export interface PrivateUserProfile {
  id: number;
  username: string;
  email: string;
  display_name: string;
  bio: string;
  phone: string;
  private_note: string;
  last_seen: string;
  created_at: string;
}

interface ProfileModalProps {
  user: PrivateUserProfile;
  onClose: () => void;
  onUpdated: (updated: PrivateUserProfile) => void;
}

export default function ProfileModal({
  user,
  onClose,
  onUpdated,
}: ProfileModalProps) {
  const [displayName, setDisplayName] = useState(user.display_name);
  const [bio, setBio] = useState(user.bio);
  const [phone, setPhone] = useState(user.phone);
  const [privateNote, setPrivateNote] = useState(user.private_note);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: displayName,
          bio,
          phone,
          private_note: privateNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal menyimpan profil.");
        return;
      }
      onUpdated(data.user);
      setMessage("Profil pribadi berhasil disimpan ke Cloud Database.");
    } catch {
      setError("Koneksi ke server gagal.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
      <div className="w-full max-w-lg rounded-2xl border border-[#222e35] bg-[#111b21] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#222e35] bg-[#202c33] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#00a884]" />
            <div>
              <h2 className="text-base font-semibold text-[#e9edef]">
                Profil &amp; Data Pribadi
              </h2>
              <p className="text-xs text-[#8696a0]">
                Hanya dapat dilihat dan diubah oleh Anda (@{user.username})
              </p>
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

        <form onSubmit={handleSave} className="space-y-4 p-5">
          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {error}
            </div>
          )}
          {message && (
            <div className="rounded-lg border border-[#00a884]/40 bg-[#00a884]/10 px-3 py-2 text-sm text-[#06cf9c]">
              {message}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#222e35] bg-[#0b141a] p-3 text-xs">
            <div>
              <span className="text-[#8696a0]">Username (Publik)</span>
              <p className="mt-0.5 font-mono font-medium text-[#e9edef]">
                @{user.username}
              </p>
            </div>
            <div>
              <span className="flex items-center gap-1 text-[#8696a0]">
                <Lock className="h-3 w-3 text-[#00a884]" /> Email (Privat)
              </span>
              <p className="mt-0.5 truncate font-medium text-[#e9edef]">
                {user.email}
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#8696a0]">
              Nama Tampilan (Publik)
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-lg border border-[#2a3942] bg-[#202c33] px-3 py-2 text-sm text-[#e9edef] outline-none focus:border-[#00a884]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#8696a0]">
              Bio / Status (Publik)
            </label>
            <input
              type="text"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Contoh: Sedang mengerjakan tugas Sistem Terdistribusi"
              className="w-full rounded-lg border border-[#2a3942] bg-[#202c33] px-3 py-2 text-sm text-[#e9edef] placeholder-[#667781] outline-none focus:border-[#00a884]"
            />
          </div>

          <div className="border-t border-[#222e35] pt-3">
            <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-[#00a884]">
              <Lock className="h-3.5 w-3.5" />
              Data Pribadi (Terisolasi — Tidak Terlihat oleh User Lain)
            </p>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#8696a0]">
                  Nomor Telepon Pribadi
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  className="w-full rounded-lg border border-[#2a3942] bg-[#202c33] px-3 py-2 text-sm text-[#e9edef] placeholder-[#667781] outline-none focus:border-[#00a884]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#8696a0]">
                  Catatan Pribadi
                </label>
                <textarea
                  rows={3}
                  value={privateNote}
                  onChange={(e) => setPrivateNote(e.target.value)}
                  placeholder="Catatan rahasia yang hanya bisa diakses oleh akun Anda..."
                  className="w-full resize-none rounded-lg border border-[#2a3942] bg-[#202c33] px-3 py-2 text-sm text-[#e9edef] placeholder-[#667781] outline-none focus:border-[#00a884]"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#2a3942] px-4 py-2 text-sm text-[#8696a0] hover:bg-[#202c33] hover:text-[#e9edef]"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 rounded-lg bg-[#00a884] px-4 py-2 text-sm font-semibold text-[#0b141a] hover:bg-[#06cf9c] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
