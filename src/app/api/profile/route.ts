import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, AuthUser } from "@/lib/auth";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ user });
  } catch (error) {
    console.error("Get profile error:", error);
    return NextResponse.json(
      { error: "Gagal memuat profil pribadi." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const displayName = String(body.display_name ?? user.display_name).trim();
    const bio = String(body.bio ?? user.bio).trim().slice(0, 200);
    const phone = String(body.phone ?? user.phone).trim().slice(0, 30);
    const privateNote = String(body.private_note ?? user.private_note)
      .trim()
      .slice(0, 500);

    if (!displayName) {
      return NextResponse.json(
        { error: "Nama tampilan tidak boleh kosong." },
        { status: 400 }
      );
    }

    // Hanya memperbarui baris milik user.id yang terautentikasi (isolasi data pribadi)
    const updated = await query<AuthUser>(
      `UPDATE users
       SET display_name = $1,
           bio = $2,
           phone = $3,
           private_note = $4
       WHERE id = $5
       RETURNING id, username, email, display_name, bio, phone, private_note, last_seen, created_at`,
      [displayName, bio, phone, privateNote, user.id]
    );

    return NextResponse.json({ user: updated.rows[0] });
  } catch (error) {
    console.error("Update profile error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui profil pribadi." },
      { status: 500 }
    );
  }
}
