import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { query } from "@/lib/db";
import { createSessionToken, setSessionCookie, AuthUser } from "@/lib/auth";

interface UserWithPassword extends AuthUser {
  password_hash: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const identifier = String(body.identifier ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    if (!identifier || !password) {
      return NextResponse.json(
        { error: "Username/email dan password wajib diisi." },
        { status: 400 }
      );
    }

    const res = await query<UserWithPassword>(
      `SELECT id, username, email, password_hash, display_name, bio, phone, private_note, last_seen, created_at
       FROM users
       WHERE username = $1 OR email = $1
       LIMIT 1`,
      [identifier]
    );

    const userRow = res.rows[0];
    if (!userRow) {
      return NextResponse.json(
        { error: "Username/email atau password salah." },
        { status: 401 }
      );
    }

    const valid = await bcrypt.compare(password, userRow.password_hash);
    if (!valid) {
      return NextResponse.json(
        { error: "Username/email atau password salah." },
        { status: 401 }
      );
    }

    await query("UPDATE users SET last_seen = CURRENT_TIMESTAMP WHERE id = $1", [
      userRow.id,
    ]);

    const token = await createSessionToken(userRow.id, userRow.username);
    await setSessionCookie(token);

    const { password_hash: _, ...safeUser } = userRow;
    void _;

    return NextResponse.json({ user: safeUser }, { status: 200 });
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "Gagal login. Periksa koneksi Cloud Database." },
      { status: 500 }
    );
  }
}
