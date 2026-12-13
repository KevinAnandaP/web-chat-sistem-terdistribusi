export interface BackupMessageItem {
  sender_username: string;
  receiver_username: string;
  content: string;
  is_read: boolean;
  sent_at: string;
}

export interface BackupSnapshot {
  version: 1;
  backedUpAt: string;
  user: {
    username: string;
    email: string;
    display_name: string;
    bio: string;
    phone: string;
    private_note: string;
  };
  messages: BackupMessageItem[];
}

export interface BackupMeta {
  configured: boolean;
  online: boolean;
  exists: boolean;
  backedUpAt: string | null;
  messageCount: number;
  sizeBytes: number;
}

function getBackupConfig(): { url: string; apiKey: string } | null {
  const rawUrl = (process.env.BACKUP_STORAGE_URL ?? "").trim().replace(/\/+$/, "");
  if (!rawUrl) return null;
  return {
    url: rawUrl,
    apiKey: process.env.BACKUP_API_KEY ?? "",
  };
}

function buildHeaders(apiKey: string, hasJsonBody = false): HeadersInit {
  const headers: Record<string, string> = {};
  if (apiKey) headers["x-backup-key"] = apiKey;
  if (hasJsonBody) headers["Content-Type"] = "application/json";
  return headers;
}

export async function fetchBackupMeta(username: string): Promise<BackupMeta> {
  const cfg = getBackupConfig();
  if (!cfg) {
    return {
      configured: false,
      online: false,
      exists: false,
      backedUpAt: null,
      messageCount: 0,
      sizeBytes: 0,
    };
  }

  try {
    const res = await fetch(
      `${cfg.url}/backups/${encodeURIComponent(username)}/meta`,
      {
        method: "GET",
        headers: buildHeaders(cfg.apiKey),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!res.ok) {
      return {
        configured: true,
        online: false,
        exists: false,
        backedUpAt: null,
        messageCount: 0,
        sizeBytes: 0,
      };
    }

    const data = await res.json();
    return {
      configured: true,
      online: true,
      exists: Boolean(data.exists),
      backedUpAt: data.backedUpAt ?? null,
      messageCount: Number(data.messageCount ?? 0),
      sizeBytes: Number(data.sizeBytes ?? 0),
    };
  } catch {
    return {
      configured: true,
      online: false,
      exists: false,
      backedUpAt: null,
      messageCount: 0,
      sizeBytes: 0,
    };
  }
}

export async function uploadBackupSnapshot(
  username: string,
  snapshot: BackupSnapshot
): Promise<{ backedUpAt: string | null; messageCount: number; sizeBytes: number }> {
  const cfg = getBackupConfig();
  if (!cfg) {
    throw new Error("BACKUP_STORAGE_URL belum diatur.");
  }

  const res = await fetch(
    `${cfg.url}/backups/${encodeURIComponent(username)}`,
    {
      method: "PUT",
      headers: buildHeaders(cfg.apiKey, true),
      body: JSON.stringify(snapshot),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    }
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Gagal menyimpan cadangan ke Backup Storage.");
  }

  return {
    backedUpAt: data.backedUpAt ?? snapshot.backedUpAt,
    messageCount: Number(data.messageCount ?? snapshot.messages.length),
    sizeBytes: Number(data.sizeBytes ?? 0),
  };
}

export async function downloadBackupSnapshot(
  username: string
): Promise<BackupSnapshot | null> {
  const cfg = getBackupConfig();
  if (!cfg) {
    throw new Error("BACKUP_STORAGE_URL belum diatur.");
  }

  const res = await fetch(
    `${cfg.url}/backups/${encodeURIComponent(username)}`,
    {
      method: "GET",
      headers: buildHeaders(cfg.apiKey),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    }
  );

  if (res.status === 404) {
    return null;
  }

  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new Error(data?.error || "Gagal mengambil cadangan dari Backup Storage.");
  }

  return data as BackupSnapshot;
}
