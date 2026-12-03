import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

interface MessageRow {
  id: string;
  sender_id: number;
  receiver_id: number;
  content: string;
  is_read: boolean;
  sent_at: string;
}

/**
 * GET /api/messages?peerId=<id>
 * Hanya mengembalikan percakapan antara user yang login dan peerId.
 * User tidak dapat melihat percakapan antar user lain.
 */
export async function GET(request: NextRequest) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const peerIdParam = request.nextUrl.searchParams.get("peerId");
    const peerId = Number(peerIdParam);

    if (!Number.isInteger(peerId) || peerId <= 0 || peerId === currentUser.id) {
      return NextResponse.json(
        { error: "Parameter peerId tidak valid." },
        { status: 400 }
      );
    }

    // Tandai pesan dari lawan bicara yang masuk ke currentUser sebagai sudah dibaca
    await query(
      `UPDATE messages
       SET is_read = TRUE
       WHERE sender_id = $1 AND receiver_id = $2 AND is_read = FALSE`,
      [peerId, currentUser.id]
    );

    const res = await query<MessageRow>(
      `SELECT id, sender_id, receiver_id, content, is_read, sent_at
       FROM messages
       WHERE (sender_id = $1 AND receiver_id = $2)
          OR (sender_id = $2 AND receiver_id = $1)
       ORDER BY sent_at ASC, id ASC`,
      [currentUser.id, peerId]
    );

    const timeRes = await query<{ server_time: string }>(
      "SELECT CURRENT_TIMESTAMP AS server_time"
    );

    return NextResponse.json({
      messages: res.rows,
      serverTime: timeRes.rows[0].server_time,
    });
  } catch (error) {
    console.error("Get messages error:", error);
    return NextResponse.json(
      { error: "Gagal mengambil pesan." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/messages
 * Mengirim pesan baru; waktu sent_at otomatis menggunakan CURRENT_TIMESTAMP dari server database.
 */
export async function POST(request: NextRequest) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const receiverId = Number(body.receiverId);
    const content = String(body.content ?? "").trim();

    if (!Number.isInteger(receiverId) || receiverId <= 0) {
      return NextResponse.json(
        { error: "Penerima pesan tidak valid." },
        { status: 400 }
      );
    }

    if (receiverId === currentUser.id) {
      return NextResponse.json(
        { error: "Tidak dapat mengirim pesan ke diri sendiri." },
        { status: 400 }
      );
    }

    if (!content || content.length > 2000) {
      return NextResponse.json(
        { error: "Isi pesan harus 1 sampai 2000 karakter." },
        { status: 400 }
      );
    }

    const target = await query<{ id: number }>(
      "SELECT id FROM users WHERE id = $1 LIMIT 1",
      [receiverId]
    );

    if (target.rows.length === 0) {
      return NextResponse.json(
        { error: "User tujuan tidak ditemukan." },
        { status: 404 }
      );
    }

    const inserted = await query<MessageRow>(
      `INSERT INTO messages (sender_id, receiver_id, content)
       VALUES ($1, $2, $3)
       RETURNING id, sender_id, receiver_id, content, is_read, sent_at`,
      [currentUser.id, receiverId, content]
    );

    return NextResponse.json({ message: inserted.rows[0] }, { status: 201 });
  } catch (error) {
    console.error("Send message error:", error);
    return NextResponse.json(
      { error: "Gagal mengirim pesan." },
      { status: 500 }
    );
  }
}
