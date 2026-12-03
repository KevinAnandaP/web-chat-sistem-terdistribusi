/**
 * Dijalankan sekali saat server start (Next.js instrumentation hook).
 * Tujuannya: gagal cepat dan jelas bila konfigurasi production tidak lengkap,
 * bukan menjawab 500 "periksa koneksi database" saat user mencoba login.
 */
export async function register(): Promise<void> {
  const problems: string[] = [];

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    problems.push("DATABASE_URL belum diatur.");
  } else if (!/^postgres(ql)?:\/\//.test(databaseUrl)) {
    problems.push("DATABASE_URL harus berupa URL postgresql://…");
  }

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < 32) {
    problems.push(
      "JWT_SECRET belum diatur atau kurang dari 32 karakter. Buat dengan: openssl rand -base64 48"
    );
  }

  if (process.env.DATABASE_SSL === "verify-full" && !process.env.DATABASE_SSL_CA) {
    problems.push("DATABASE_SSL=verify-full memerlukan DATABASE_SSL_CA.");
  }

  if (process.env.COOKIE_SECURE !== "true" && process.env.NODE_ENV === "production") {
    const bind = process.env.APP_BIND_ADDR;
    if (bind && bind !== "127.0.0.1") {
      console.warn(
        "[config] COOKIE_SECURE bukan true sementara aplikasi terbuka ke jaringan: " +
          "cookie sesi akan terkirim tanpa flag Secure. Aktifkan HTTPS lalu set COOKIE_SECURE=true."
      );
    }
  }

  if (problems.length > 0) {
    const message = `Konfigurasi tidak valid:\n${problems.map((p) => `  - ${p}`).join("\n")}`;
    if (process.env.NODE_ENV === "production") {
      throw new Error(message);
    }
    console.warn(`[config] ${message}`);
  }
}
