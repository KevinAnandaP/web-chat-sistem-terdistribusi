import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { query } from "@/lib/db";
import { createSessionToken, setSessionCookie, AuthUser } from "@/lib/auth";
import { rateLimit, clientKey } from "@/lib/rate-limit";

const REGISTER_LIMIT = 5;
const REGISTER_WINDOW_MS = 60 * 60 * 1000;

export async function POST(request: NextRequest) {
  try {
    const limiter = rateLimit(
      clientKey(request, "register"),
      REGISTER_LIMIT,
      REGISTER_WINDOW_MS
    );
    if (!limiter.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak pendaftaran dari alamat ini. Coba lagi nanti." },
        {
          status: 429,
          headers: { "Retry-After": String(limiter.retryAfterSeconds) },
        }
      );
    }

    const body = await request.json();
    const username = String(body.username ?? "").trim().toLowerCase();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const confirmPassword = String(body.confirmPassword ?? "");
    const displayName = String(body.displayName ?? username).trim();

    if (!username || !email || !password || !confirmPassword) {
      return NextResponse.json(
        { error: "Username, email, dan password wajib diisi." },
        { status: 400 }
      );
    }

    if (!/^[a-z0-9_.-]{3,30}$/.test(username)) {
      return NextResponse.json(
        {
          error:
            "Username harus 3-30 karakter (huruf kecil, angka, titik, strip, atau underscore).",
        },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Format email tidak valid." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password minimal 6 karakter." },
        { status: 400 }
      );
    }

    if (password !== confirmPassword) {
      return NextResponse.json(
        { error: "Konfirmasi password tidak cocok." },
        { status: 400 }
      );
    }

    const existing = await query<{ username: string; email: string }>(
      "SELECT username, email FROM users WHERE username = $1 OR email = $2",
      [username, email]
    );

    if (existing.rows.length > 0) {
      const usernameTaken = existing.rows.some((r) => r.username === username);
      const emailTaken = existing.rows.some((r) => r.email === email);

      if (usernameTaken && emailTaken) {
        return NextResponse.json(
          { error: "Username dan email sudah terdaftar." },
          { status: 409 }
        );
      }
      if (usernameTaken) {
        return NextResponse.json(
          { error: "Username sudah digunakan." },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: "Email sudah terdaftar." },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 10);

    let inserted;
    try {
      inserted = await query<AuthUser>(
        `INSERT INTO users (username, email, password_hash, display_name)
         VALUES ($1, $2, $3, $4)
         RETURNING id, username, email, display_name, bio, phone, private_note, last_seen, created_at`,
        [username, email, passwordHash, displayName || username]
      );
    } catch (insertError) {
      // Dua permintaan bersamaan bisa lolos pengecekan di atas; unique constraint
      // yang jadi penentu terakhir. Petakan ke 409, bukan 500.
      if ((insertError as { code?: string }).code === "23505") {
        const constraint = (insertError as { constraint?: string }).constraint ?? "";
        const message = constraint.includes("email")
          ? "Email sudah terdaftar."
          : "Username sudah digunakan.";
        return NextResponse.json({ error: message }, { status: 409 });
      }
      throw insertError;
    }

    const user = inserted.rows[0];
    const token = await createSessionToken(user.id, user.username);
    await setSessionCookie(token);

    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    console.error("Register error:", error);
    return NextResponse.json(
      { error: "Gagal mendaftarkan akun. Periksa koneksi database." },
      { status: 500 }
    );
  }
}
