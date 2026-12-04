# Dokumentasi Backend

Ringkasan singkat struktur backend (Next.js App Router + PostgreSQL).

## 1. Core & Utilitas

- [src/instrumentation.ts](../src/instrumentation.ts) — Validasi env saat server start (`DATABASE_URL`, `JWT_SECRET`, SSL CA, dan peringatan `COOKIE_SECURE`).
- [src/lib/db.ts](../src/lib/db.ts) — Koneksi `pg.Pool` singleton ke PostgreSQL dengan dukungan mode `DATABASE_SSL` (`disable`, `require`, `verify-full`) dan handler error koneksi idle.
- [src/lib/auth.ts](../src/lib/auth.ts) — Helper JWT (`jose`, HS256, 7 hari) pada `HttpOnly` cookie `chat_session`. `getCurrentUser()` memverifikasi sesi dan meng-update `last_seen` maksimal 1x per 60 detik.
- [src/lib/rate-limit.ts](../src/lib/rate-limit.ts) — Rate limiter in-memory (*fixed window*) berbasis IP klien.

## 2. HTTP API (`src/app/api/`)

### Autentikasi
- [src/app/api/auth/register/route.ts](../src/app/api/auth/register/route.ts) — `POST`: Daftar akun (rate limit 5x/jam), validasi format + konfirmasi password, cek duplikat `username`/`email` (termasuk kode PG `23505` → `409`), hash `bcryptjs`, lalu set cookie sesi.
- [src/app/api/auth/login/route.ts](../src/app/api/auth/login/route.ts) — `POST`: Login pakai `username`/`email` + `password` (rate limit 10x/menit), update `last_seen`, lalu set cookie sesi.
- [src/app/api/auth/logout/route.ts](../src/app/api/auth/logout/route.ts) — `POST`: Hapus cookie sesi `chat_session`.
- [src/app/api/auth/me/route.ts](../src/app/api/auth/me/route.ts) — `GET`: Ambil profil lengkap user yang sedang login beserta `APP_NODE_NAME`.

### Chat, Kontak & Profil
- [src/app/api/users/route.ts](../src/app/api/users/route.ts) — `GET`: Daftar kontak lain (hanya field publik) beserta preview pesan terakhir dan jumlah *unread* dengan user login.
- [src/app/api/messages/route.ts](../src/app/api/messages/route.ts) — `GET` (`?peerId=...`) ambil riwayat chat terisolasi antara user login & `peerId` sekaligus menandai pesan masuk terbaca; `POST` kirim pesan baru dengan timestamp `CURRENT_TIMESTAMP` server DB.
- [src/app/api/profile/route.ts](../src/app/api/profile/route.ts) — `GET` & `PATCH`: Baca dan ubah profil serta data pribadi (`display_name`, `bio`, `phone`, `private_note`) khusus milik user login.

### Sistem & Monitoring
- [src/app/api/server-time/route.ts](../src/app/api/server-time/route.ts) — `GET`: Ambil waktu dan timezone langsung dari PostgreSQL (`CURRENT_TIMESTAMP`).
- [src/app/api/health/route.ts](../src/app/api/health/route.ts) — `GET`: Healthcheck DB (`SELECT 1`) + latensi untuk Docker healthcheck (`200 ok` / `503 degraded`).

## 3. Database & Script Server

- [db/init.sql](../db/init.sql) — Skema tabel `users`, `messages`, dan index PostgreSQL.
- [scripts/deploy.sh](../scripts/deploy.sh), [scripts/backup.sh](../scripts/backup.sh), [scripts/cron-backup.sh](../scripts/cron-backup.sh) — Script pendukung deployment dan backup harian DB di server.
