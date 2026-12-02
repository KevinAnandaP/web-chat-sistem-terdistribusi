"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquare, Lock, Server, Database } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [identifier, setIdentifier] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { identifier, password }
          : { username, email, displayName, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Terjadi kesalahan.");
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke Application Server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0b141a] px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-[#222e35] bg-[#111b21] shadow-2xl overflow-hidden">
        <div className="bg-[#00a884] px-6 py-6 text-[#0b141a]">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0b141a]/15">
              <MessageSquare className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">SisTer Chat</h1>
              <p className="text-xs font-medium opacity-90">
                Client-Server HTTP &bull; Cloud PostgreSQL Sync
              </p>
            </div>
          </div>
        </div>

        <div className="p-6">
          <div className="mb-6 grid grid-cols-2 rounded-lg bg-[#202c33] p-1">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`rounded-md py-2 text-sm font-semibold transition ${
                mode === "login"
                  ? "bg-[#00a884] text-[#0b141a]"
                  : "text-[#8696a0] hover:text-[#e9edef]"
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`rounded-md py-2 text-sm font-semibold transition ${
                mode === "register"
                  ? "bg-[#00a884] text-[#0b141a]"
                  : "text-[#8696a0] hover:text-[#e9edef]"
              }`}
            >
              Daftar Akun
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2.5 text-sm text-red-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "login" ? (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#8696a0]">
                  Username atau Email
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="contoh: kevin atau kevin@email.com"
                  className="w-full rounded-lg border border-[#2a3942] bg-[#202c33] px-3.5 py-2.5 text-sm text-[#e9edef] placeholder-[#667781] outline-none focus:border-[#00a884]"
                />
              </div>
            ) : (
              <>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#8696a0]">
                    Nama Tampilan
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Nama lengkap Anda"
                    className="w-full rounded-lg border border-[#2a3942] bg-[#202c33] px-3.5 py-2.5 text-sm text-[#e9edef] placeholder-[#667781] outline-none focus:border-[#00a884]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#8696a0]">
                    Username
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="huruf kecil, angka, _ . -"
                    className="w-full rounded-lg border border-[#2a3942] bg-[#202c33] px-3.5 py-2.5 text-sm text-[#e9edef] placeholder-[#667781] outline-none focus:border-[#00a884]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#8696a0]">
                    Email (Pribadi)
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="w-full rounded-lg border border-[#2a3942] bg-[#202c33] px-3.5 py-2.5 text-sm text-[#e9edef] placeholder-[#667781] outline-none focus:border-[#00a884]"
                  />
                </div>
              </>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#8696a0]">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full rounded-lg border border-[#2a3942] bg-[#202c33] px-3.5 py-2.5 text-sm text-[#e9edef] placeholder-[#667781] outline-none focus:border-[#00a884]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#00a884] py-2.5 text-sm font-semibold text-[#0b141a] transition hover:bg-[#06cf9c] disabled:opacity-50"
            >
              {loading
                ? "Memproses..."
                : mode === "login"
                  ? "Masuk ke Aplikasi"
                  : "Buat Akun Baru"}
            </button>
          </form>

          <div className="mt-6 grid grid-cols-3 gap-2 border-t border-[#222e35] pt-4 text-[11px] text-[#8696a0]">
            <div className="flex items-center gap-1.5">
              <Server className="h-3.5 w-3.5 text-[#00a884]" />
              <span>HTTP Server</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 text-[#00a884]" />
              <span>Cloud DB Time</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-[#00a884]" />
              <span>Data Privat</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
