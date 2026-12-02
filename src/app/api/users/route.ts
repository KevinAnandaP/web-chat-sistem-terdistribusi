import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

interface PublicUserContact {
  id: number;
  username: string;
  display_name: string;
  bio: string;
  last_seen: string;
  last_message: string | null;
  last_message_at: string | null;
  unread_count: number;
}

/**
 * Mengembalikan daftar pengguna lain sebatas info publik untuk memulai chat.
 * Data pribadi (email, phone, private_note, password_hash) TIDAK pernah dikirim ke user lain.
 */
export async function GET() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const res = await query<PublicUserContact>(
      `SELECT
        u.id,
        u.username,
        u.display_name,
        u.bio,
        u.last_seen,
        lm.content AS last_message,
        lm.sent_at AS last_message_at,
        COALESCE(unread.cnt, 0)::int AS unread_count
      FROM users u
      LEFT JOIN LATERAL (
        SELECT m.content, m.sent_at
        FROM messages m
        WHERE (m.sender_id = $1 AND m.receiver_id = u.id)
           OR (m.sender_id = u.id AND m.receiver_id = $1)
        ORDER BY m.sent_at DESC, m.id DESC
        LIMIT 1
      ) lm ON TRUE
      LEFT JOIN (
        SELECT sender_id, COUNT(*) AS cnt
        FROM messages
        WHERE receiver_id = $1 AND is_read = FALSE
        GROUP BY sender_id
      ) unread ON unread.sender_id = u.id
      WHERE u.id <> $1
      ORDER BY lm.sent_at DESC NULLS LAST, u.display_name ASC`,
      [currentUser.id]
    );

    return NextResponse.json({ users: res.rows });
  } catch (error) {
    console.error("List users error:", error);
    return NextResponse.json(
      { error: "Gagal mengambil daftar pengguna." },
      { status: 500 }
    );
  }
}
