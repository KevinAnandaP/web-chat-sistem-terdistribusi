import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { downloadBackupSnapshot } from "@/lib/backup-client";

export const dynamic = "force-dynamic";

/**
 * POST /api/backup/restore
 * Pulihkan profil & pesan milik user login dari Backup Storage (PC anggota)
 * ke Cloud Database tanpa menduplikasi pesan yang sudah ada.
 */
export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const snapshot = await downloadBackupSnapshot(user.username);
    if (!snapshot) {
      return NextResponse.json(
        { error: "Belum ada cadangan untuk akun ini." },
        { status: 404 }
      );
    }

    // Pulihkan profil milik user sendiri
    if (snapshot.user) {
      await query(
        `UPDATE users
         SET display_name = $1,
             bio = $2,
             phone = $3,
             private_note = $4
         WHERE id = $5`,
        [
          snapshot.user.display_name || user.display_name,
          snapshot.user.bio ?? "",
          snapshot.user.phone ?? "",
          snapshot.user.private_note ?? "",
          user.id,
        ]
      );
    }

    // Kumpulkan semua username yang terlibat untuk dicocokkan dengan users.id saat ini
    const usernames = new Set<string>([user.username]);
    for (const m of snapshot.messages) {
      if (m.sender_username) usernames.add(m.sender_username.toLowerCase());
      if (m.receiver_username) usernames.add(m.receiver_username.toLowerCase());
    }

    const usersRes = await query<{ id: number; username: string }>(
      "SELECT id, username FROM users WHERE username = ANY($1::text[])",
      [Array.from(usernames)]
    );

    const idByUsername = new Map<string, number>();
    for (const row of usersRes.rows) {
      idByUsername.set(row.username.toLowerCase(), row.id);
    }

    let restoredMessages = 0;
    let skippedMessages = 0;

    for (const m of snapshot.messages) {
      const senderId = idByUsername.get(String(m.sender_username).toLowerCase());
      const receiverId = idByUsername.get(String(m.receiver_username).toLowerCase());

      // Pastikan pesan memang melibatkan user yang login & lawan bicara ada di DB
      if (
        !senderId ||
        !receiverId ||
        (senderId !== user.id && receiverId !== user.id)
      ) {
        skippedMessages += 1;
        continue;
      }

      // Cek agar tidak terjadi duplikasi bila di-restore lebih dari sekali.
      // Bandingkan di presisi milidetik agar cocok dengan backup lama (JS Date) maupun baru (mikrodetik).
      const exists = await query<{ id: string }>(
        `SELECT id FROM messages
         WHERE sender_id = $1
           AND receiver_id = $2
           AND content = $3
           AND date_trunc('milliseconds', sent_at) = date_trunc('milliseconds', $4::timestamptz)
         LIMIT 1`,
        [senderId, receiverId, m.content, m.sent_at]
      );

      if (exists.rows.length > 0) {
        continue;
      }

      await query(
        `INSERT INTO messages (sender_id, receiver_id, content, is_read, sent_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [senderId, receiverId, m.content, Boolean(m.is_read), m.sent_at]
      );
      restoredMessages += 1;
    }

    return NextResponse.json({
      ok: true,
      backedUpAt: snapshot.backedUpAt,
      totalInBackup: snapshot.messages.length,
      restoredMessages,
      skippedMessages,
    });
  } catch (error) {
    console.error("Restore backup error:", error);
    const message =
      error instanceof Error
        ? error.message
        : "Gagal memulihkan cadangan dari Backup Storage.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
