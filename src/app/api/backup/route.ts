import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import {
  BackupMessageItem,
  BackupSnapshot,
  fetchBackupMeta,
  uploadBackupSnapshot,
} from "@/lib/backup-client";

export const dynamic = "force-dynamic";

/**
 * GET /api/backup
 * Ambil status cadangan terakhir milik user yang sedang login.
 */
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const meta = await fetchBackupMeta(user.username);
    return NextResponse.json(meta);
  } catch (error) {
    console.error("Get backup meta error:", error);
    return NextResponse.json(
      { error: "Gagal memeriksa status cadangan." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/backup
 * Cadangkan data profil dan seluruh riwayat pesan milik user login
 * ke Backup Storage (PC anggota) via HTTP.
 */
export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const timeRes = await query<{ now: string }>(
      "SELECT CURRENT_TIMESTAMP AS now"
    );

    const msgRes = await query<BackupMessageItem>(
      `SELECT
         s.username AS sender_username,
         r.username AS receiver_username,
         m.content,
         m.is_read,
         to_char(m.sent_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS sent_at
       FROM messages m
       JOIN users s ON s.id = m.sender_id
       JOIN users r ON r.id = m.receiver_id
       WHERE m.sender_id = $1 OR m.receiver_id = $1
       ORDER BY m.sent_at ASC, m.id ASC`,
      [user.id]
    );

    const snapshot: BackupSnapshot = {
      version: 1,
      backedUpAt: timeRes.rows[0].now,
      user: {
        username: user.username,
        email: user.email,
        display_name: user.display_name,
        bio: user.bio,
        phone: user.phone,
        private_note: user.private_note,
      },
      messages: msgRes.rows,
    };

    const result = await uploadBackupSnapshot(user.username, snapshot);

    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (error) {
    console.error("Create backup error:", error);
    const message =
      error instanceof Error
        ? error.message
        : "Gagal membuat cadangan ke Backup Storage.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
