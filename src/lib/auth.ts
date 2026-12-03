import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { query } from "./db";

export const SESSION_COOKIE_NAME = "chat_session";

/** Jendela minimum antar penulisan last_seen, agar polling 2 detik tidak menulis tiap request. */
const PRESENCE_WRITE_INTERVAL_SECONDS = 60;

const USER_COLUMNS =
  "id, username, email, display_name, bio, phone, private_note, last_seen, created_at";

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  display_name: string;
  bio: string;
  phone: string;
  private_note: string;
  last_seen: string;
  created_at: string;
}

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  const isProduction = process.env.NODE_ENV === "production";

  if (!secret || secret.length < 32) {
    if (isProduction) {
      throw new Error(
        "JWT_SECRET wajib diatur minimal 32 karakter pada NODE_ENV=production. Buat dengan: openssl rand -base64 48"
      );
    }
    console.warn(
      "JWT_SECRET belum diatur (mode development). Memakai secret sementara — jangan dipakai di production."
    );
    return new TextEncoder().encode(
      "dev-only-insecure-secret-change-in-env-32chars"
    );
  }

  return new TextEncoder().encode(secret);
}

export async function createSessionToken(userId: number, username: string): Promise<string> {
  return new SignJWT({ sub: String(userId), username })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<{ userId: number; username: string } | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.sub) return null;
    const userId = Number(payload.sub);
    if (!Number.isInteger(userId) || userId <= 0) return null;
    return {
      userId,
      username: typeof payload.username === "string" ? payload.username : "",
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7 hari
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: 0,
  });
}

/**
 * Mengambil user yang sedang login beserta data pribadinya.
 *
 * `last_seen` hanya ditulis bila sudah lebih tua dari PRESENCE_WRITE_INTERVAL_SECONDS.
 * Dengan polling 2 detik, ini mengubah ~30 UPDATE/menit/user menjadi 1 UPDATE/menit/user.
 */
export async function getCurrentUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const session = await verifySessionToken(token);
  if (!session) return null;

  const touched = await query<AuthUser>(
    `UPDATE users
     SET last_seen = CURRENT_TIMESTAMP
     WHERE id = $1
       AND last_seen < CURRENT_TIMESTAMP - ($2 || ' seconds')::interval
     RETURNING ${USER_COLUMNS}`,
    [session.userId, String(PRESENCE_WRITE_INTERVAL_SECONDS)]
  );

  if (touched.rows[0]) return touched.rows[0];

  // Baris masih segar (atau user sudah dihapus) — cukup baca tanpa menulis.
  const read = await query<AuthUser>(
    `SELECT ${USER_COLUMNS} FROM users WHERE id = $1`,
    [session.userId]
  );

  return read.rows[0] ?? null;
}
