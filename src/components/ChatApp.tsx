"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckCheck,
  Clock,
  HardDrive,
  LogOut,
  MessageSquare,
  Search,
  Send,
  Server,
  User as UserIcon,
  ArrowLeft,
} from "lucide-react";
import ProfileModal, { PrivateUserProfile } from "./ProfileModal";
import BackupModal from "./BackupModal";

interface ContactUser {
  id: number;
  username: string;
  display_name: string;
  bio: string;
  last_seen: string;
  last_message: string | null;
  last_message_at: string | null;
  unread_count: number;
}

interface ChatMessage {
  id: string;
  sender_id: number;
  receiver_id: number;
  content: string;
  is_read: boolean;
  sent_at: string;
}

function formatCloudTime(isoString: string | null | undefined, tz?: string) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: tz || undefined,
    }).format(date);
  } catch {
    return date.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
}

function formatFullCloudClock(ms: number | null, tz?: string) {
  if (ms === null) return "Sinkronisasi...";
  const date = new Date(ms);
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZone: tz || undefined,
    }).format(date);
  } catch {
    return date.toLocaleString("id-ID");
  }
}

function getInitials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export default function ChatApp() {
  const router = useRouter();
  const [me, setMe] = useState<PrivateUserProfile | null>(null);
  const [nodeName, setNodeName] = useState<string>("Local-App-Server");
  const [loadingAuth, setLoadingAuth] = useState(true);

  const [contacts, setContacts] = useState<ContactUser[]>([]);
  const [search, setSearch] = useState("");
  const [selectedPeerId, setSelectedPeerId] = useState<number | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  const [showProfile, setShowProfile] = useState(false);
  const [showBackup, setShowBackup] = useState(false);
  const [cloudTimezone, setCloudTimezone] = useState<string | undefined>(undefined);
  const [cloudOffsetMs, setCloudOffsetMs] = useState<number | null>(null);
  const [cloudNowMs, setCloudNowMs] = useState<number | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const selectedPeer = useMemo(
    () => contacts.find((c) => c.id === selectedPeerId) ?? null,
    [contacts, selectedPeerId]
  );

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.display_name.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q)
    );
  }, [contacts, search]);

  const syncCloudTime = useCallback(async () => {
    try {
      const before = Date.now();
      const res = await fetch("/api/server-time", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const after = Date.now();
      const serverMs = new Date(data.serverTime).getTime();
      if (!Number.isNaN(serverMs)) {
        const midpoint = (before + after) / 2;
        const offset = serverMs - midpoint;
        setCloudOffsetMs(offset);
        setCloudNowMs(Date.now() + offset);
      }
      if (data.timezone) setCloudTimezone(data.timezone);
      if (data.nodeName) setNodeName(data.nodeName);
    } catch {
      // Abaikan gangguan sementara saat polling
    }
  }, []);

  const fetchContacts = useCallback(async () => {
    try {
      const res = await fetch("/api/users", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setContacts(data.users ?? []);
    } catch {
      // Abaikan error jaringan sementara
    }
  }, [router]);

  const fetchMessages = useCallback(
    async (peerId: number) => {
      try {
        const res = await fetch(`/api/messages?peerId=${peerId}`, {
          cache: "no-store",
        });
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        setMessages(data.messages ?? []);
      } catch {
        // Abaikan error jaringan sementara
      }
    },
    [router]
  );

  // Cek sesi login awal
  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        if (!res.ok) {
          router.replace("/login");
          return;
        }
        const data = await res.json();
        if (!active) return;
        setMe(data.user);
        if (data.nodeName) setNodeName(data.nodeName);
        setLoadingAuth(false);
        await Promise.all([syncCloudTime(), fetchContacts()]);
      } catch {
        router.replace("/login");
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [router, syncCloudTime, fetchContacts]);

  // Tick jam server setiap 1 detik berdasarkan offset waktu database
  useEffect(() => {
    if (cloudOffsetMs === null) return;
    const id = setInterval(() => {
      setCloudNowMs(Date.now() + cloudOffsetMs);
    }, 1000);
    return () => clearInterval(id);
  }, [cloudOffsetMs]);

  // Resinkronisasi offset waktu database setiap 20 detik
  useEffect(() => {
    if (!me) return;
    const id = setInterval(syncCloudTime, 20000);
    return () => clearInterval(id);
  }, [me, syncCloudTime]);

  // HTTP Polling kontak & pesan aktif setiap 2 detik
  useEffect(() => {
    if (!me) return;

    const tick = () => {
      fetchContacts();
      if (selectedPeerId !== null) {
        fetchMessages(selectedPeerId);
      }
    };

    // Tembakan pertama dijadwalkan, bukan dipanggil langsung di body effect,
    // supaya render pertama tidak memicu setState berantai.
    const kickoff = setTimeout(tick, 0);
    const id = setInterval(tick, 2000);

    return () => {
      clearTimeout(kickoff);
      clearInterval(id);
    };
  }, [me, selectedPeerId, fetchContacts, fetchMessages]);

  // Auto-scroll ke pesan terbaru
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedPeerId]);

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!selectedPeerId || !draft.trim() || sending) return;

    setSending(true);
    const content = draft.trim();
    setDraft("");

    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receiverId: selectedPeerId, content }),
      });
      if (res.ok) {
        const data = await res.json();
        setMessages((prev) => [...prev, data.message]);
        fetchContacts();
      } else {
        setDraft(content);
      }
    } catch {
      setDraft(content);
    } finally {
      setSending(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  if (loadingAuth || !me) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#0b141a] text-sm text-[#8696a0]">
        Memuat Application Server &amp; memverifikasi sesi...
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-[#0b141a] text-[#e9edef]">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222e35] bg-[#111b21] px-4 py-2 text-xs">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 font-semibold text-[#00a884]">
            <MessageSquare className="h-4 w-4" />
            Web Chat
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#202c33] px-2.5 py-0.5 text-[#8696a0]">
            <Server className="h-3 w-3 text-[#00a884]" />
            <strong className="text-[#e9edef]">{nodeName}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2 rounded-full bg-[#202c33] px-3 py-1 font-mono text-[11px] text-[#d1d7db]">
          <Clock className="h-3.5 w-3.5 text-[#00a884]" />
          <strong className="text-[#06cf9c]">
            {formatFullCloudClock(cloudNowMs, cloudTimezone)}
          </strong>
        </div>
      </header>

      {/* Main 2-Column WhatsApp Layout */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Sidebar Kiri: Profil User + Daftar Kontak */}
        <aside
          className={`${
            selectedPeer ? "hidden md:flex" : "flex"
          } w-full flex-col border-r border-[#222e35] bg-[#111b21] md:w-80 lg:w-96`}
        >
          {/* Header Profil User Login */}
          <div className="flex items-center justify-between bg-[#202c33] px-4 py-3">
            <button
              type="button"
              onClick={() => setShowProfile(true)}
              className="flex items-center gap-3 text-left hover:opacity-90"
              title="Kelola profil & data pribadi Anda"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#00a884] text-sm font-bold text-[#0b141a]">
                {getInitials(me.display_name)}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#e9edef]">
                  {me.display_name}
                </p>
                <p className="truncate text-xs text-[#8696a0]">
                  @{me.username}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowBackup(true)}
                className="rounded-lg p-2 text-[#aebac1] hover:bg-[#2a3942]"
                title="Cadangan Chat"
              >
                <HardDrive className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowProfile(true)}
                className="rounded-lg p-2 text-[#aebac1] hover:bg-[#2a3942]"
                title="Profil Saya"
              >
                <UserIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg p-2 text-[#aebac1] hover:bg-[#2a3942] hover:text-red-400"
                title="Keluar"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Search Kontak */}
          <div className="border-b border-[#222e35] p-2.5">
            <div className="flex items-center gap-2 rounded-lg bg-[#202c33] px-3 py-1.5">
              <Search className="h-4 w-4 text-[#8696a0]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari pengguna untuk chat..."
                className="w-full bg-transparent text-sm text-[#e9edef] placeholder-[#8696a0] outline-none"
              />
            </div>
          </div>

          {/* Daftar Kontak */}
          <div className="flex-1 overflow-y-auto">
            {filteredContacts.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#8696a0]">
                {contacts.length === 0
                  ? "Belum ada pengguna lain yang terdaftar."
                  : "Pengguna tidak ditemukan."}
              </div>
            ) : (
              filteredContacts.map((contact) => {
                const isSelected = contact.id === selectedPeerId;
                return (
                  <button
                    key={contact.id}
                    type="button"
                    onClick={() => setSelectedPeerId(contact.id)}
                    className={`flex w-full items-center gap-3 border-b border-[#222e35]/60 px-4 py-3 text-left transition ${
                      isSelected ? "bg-[#2a3942]" : "hover:bg-[#202c33]"
                    }`}
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#2a3942] text-sm font-semibold text-[#00a884] ring-1 ring-[#00a884]/30">
                      {getInitials(contact.display_name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-medium text-[#e9edef]">
                          {contact.display_name}
                        </p>
                        {contact.last_message_at && (
                          <span className="shrink-0 text-[11px] text-[#8696a0]">
                            {formatCloudTime(
                              contact.last_message_at,
                              cloudTimezone
                            )}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p className="truncate text-xs text-[#8696a0]">
                          {contact.last_message ?? `@${contact.username}`}
                        </p>
                        {contact.unread_count > 0 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#00a884] px-1.5 text-[11px] font-bold text-[#0b141a]">
                            {contact.unread_count}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Panel Kanan: Ruang Chat */}
        <main
          className={`${
            selectedPeer ? "flex" : "hidden md:flex"
          } flex-1 flex-col bg-[#0b141a]`}
        >
          {!selectedPeer ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#202c33] text-[#00a884]">
                <MessageSquare className="h-8 w-8" />
              </div>
              <h2 className="text-xl font-semibold text-[#e9edef]">
                Web Chat
              </h2>
              <p className="mt-2 max-w-sm text-sm text-[#8696a0]">
                Pilih kontak di sebelah kiri untuk mulai berkirim pesan.
              </p>
            </div>
          ) : (
            <>
              {/* Header Lawan Bicara */}
              <div className="flex items-center justify-between border-b border-[#222e35] bg-[#202c33] px-4 py-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedPeerId(null)}
                    className="rounded-lg p-1.5 text-[#aebac1] hover:bg-[#2a3942] md:hidden"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2a3942] text-sm font-semibold text-[#00a884]">
                    {getInitials(selectedPeer.display_name)}
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-[#e9edef]">
                      {selectedPeer.display_name}
                    </h2>
                    <p className="text-xs text-[#8696a0]">
                      @{selectedPeer.username}
                      {selectedPeer.bio ? ` • ${selectedPeer.bio}` : ""}
                    </p>
                  </div>
                </div>
                <span className="hidden sm:inline text-[11px] text-[#8696a0]">
                  Terakhir aktif:{" "}
                  {formatCloudTime(selectedPeer.last_seen, cloudTimezone)}
                </span>
              </div>

              {/* Daftar Pesan */}
              <div className="flex-1 space-y-2 overflow-y-auto px-4 py-4 sm:px-8">
                {messages.length === 0 ? (
                  <div className="mx-auto my-8 max-w-sm rounded-xl bg-[#182229] px-4 py-3 text-center text-xs text-[#8696a0]">
                    Belum ada pesan dengan {selectedPeer.display_name}. Kirim
                    pesan pertama Anda!
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.sender_id === me.id;
                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-xl px-3.5 py-2 shadow sm:max-w-[65%] ${
                            isMine
                              ? "rounded-tr-none bg-[#005c4b] text-[#e9edef]"
                              : "rounded-tl-none bg-[#202c33] text-[#e9edef]"
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                            {msg.content}
                          </p>
                          <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-[#aebac1]">
                            <span>
                              {formatCloudTime(msg.sent_at, cloudTimezone)}
                            </span>
                            {isMine &&
                              (msg.is_read ? (
                                <CheckCheck className="h-3.5 w-3.5 text-[#53bdeb]" />
                              ) : (
                                <Check className="h-3.5 w-3.5 text-[#aebac1]" />
                              ))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input Kirim Pesan */}
              <form
                onSubmit={handleSend}
                className="flex items-center gap-2 border-t border-[#222e35] bg-[#202c33] px-4 py-3"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={`Ketik pesan untuk ${selectedPeer.display_name}...`}
                  className="flex-1 rounded-lg bg-[#2a3942] px-4 py-2.5 text-sm text-[#e9edef] placeholder-[#8696a0] outline-none focus:ring-1 focus:ring-[#00a884]"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || sending}
                  className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#00a884] text-[#0b141a] transition hover:bg-[#06cf9c] disabled:opacity-40"
                  title="Kirim via HTTP"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          )}
        </main>
      </div>

      {showProfile && (
        <ProfileModal
          user={me}
          onClose={() => setShowProfile(false)}
          onUpdated={(updated) => setMe(updated)}
        />
      )}

      {showBackup && (
        <BackupModal
          username={me.username}
          timezone={cloudTimezone}
          onClose={() => setShowBackup(false)}
          onRestored={() => {
            fetchContacts();
            if (selectedPeerId !== null) {
              fetchMessages(selectedPeerId);
            }
            fetch("/api/auth/me", { cache: "no-store" })
              .then((r) => (r.ok ? r.json() : null))
              .then((d) => {
                if (d?.user) setMe(d.user);
              })
              .catch(() => {});
          }}
        />
      )}
    </div>
  );
}
