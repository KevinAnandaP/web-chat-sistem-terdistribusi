# Web Chat

Aplikasi chat berbasis web: Next.js 16 (App Router) + PostgreSQL 16 + Docker.
Pesan dikirim lewat HTTP, klien melakukan polling tiap 2 detik.

## Arsitektur

```
Browser
  │  fetch /api/*  (polling 2 detik)
  ▼
Next.js route handler  ──►  pg.Pool  ──►  PostgreSQL
  │                                        (users, messages)
  └─ JWT di cookie httpOnly `chat_session`
```

| Lapisan | Berkas |
| --- | --- |
| Halaman | `src/app/page.tsx`, `src/app/login/page.tsx` |
| UI chat | `src/components/ChatApp.tsx`, `src/components/ProfileModal.tsx` |
| API | `src/app/api/**/route.ts` |
| Akses DB | `src/lib/db.ts` (pool + SSL) |
| Sesi | `src/lib/auth.ts` (JWT, cookie, presence) |
| Rate limit | `src/lib/rate-limit.ts` |
| Cek konfigurasi saat start | `src/instrumentation.ts` |
| Skema | `db/init.sql` — satu-satunya sumber kebenaran |

## Endpoint

| Method | Path | Keterangan |
| --- | --- | --- |
| POST | `/api/auth/register` | Daftar akun baru, langsung membuat sesi |
| POST | `/api/auth/login` | Login via username **atau** email |
| POST | `/api/auth/logout` | Hapus cookie sesi |
| GET | `/api/auth/me` | User aktif + `nodeName` |
| GET | `/api/profile` | Profil pribadi lengkap |
| PATCH | `/api/profile` | Ubah `display_name`, `bio`, `phone`, `private_note` |
| GET | `/api/users` | Daftar pengguna lain (data publik saja) |
| GET | `/api/messages?peerId=` | Riwayat percakapan + menandai pesan masuk sudah dibaca |
| POST | `/api/messages` | Kirim pesan |
| GET | `/api/server-time` | Waktu server DB + zona waktu |
| GET | `/api/health` | Status aplikasi + konektivitas database |

`email`, `phone`, `private_note`, dan `password_hash` hanya pernah dikembalikan ke
pemiliknya lewat `/api/auth/me` dan `/api/profile`.

## Deployment di server (Docker Compose)

`docker-compose.yml` menjalankan aplikasi dan database dalam satu network internal.
Aplikasi menjangkau database lewat nama service `db`, jadi kredensial tidak
melewati jaringan publik.

```bash
git clone <repo> Sister-Webchat && cd Sister-Webchat
cp .env.example .env
# Isi JWT_SECRET (openssl rand -base64 48), POSTGRES_PASSWORD, APP_PORT
docker compose up -d --build
curl -s localhost:3050/api/health
```

Status harus `"status":"ok"` dan `"database":"reachable"`.

### Variabel `.env` yang penting

| Variabel | Default | Catatan |
| --- | --- | --- |
| `JWT_SECRET` | — | **Wajib**, minimal 32 karakter. Aplikasi menolak start di production bila kosong. |
| `POSTGRES_PASSWORD` | — | **Wajib**. Ganti dari nilai contoh. |
| `APP_PORT` | `3050` | Port host aplikasi. |
| `APP_BIND_ADDR` | `0.0.0.0` | Set `127.0.0.1` bila hanya lewat reverse proxy. |
| `COOKIE_SECURE` | `false` | Set `true` setelah HTTPS aktif. |
| `TRUST_PROXY` | `false` | Set `true` bila di belakang reverse proxy yang menulis `X-Forwarded-For`. |
| `DATABASE_SSL` | `disable` | `disable` \| `require` \| `verify-full`. |

`DATABASE_URL` di dalam compose ditimpa otomatis ke `postgresql://…@db:5432/…`,
jadi di server tidak perlu diisi manual.

### Database saja (tanpa aplikasi)

Bila aplikasi dijalankan di mesin lain:

```bash
docker compose -f docker-compose.db.yml up -d
```

Port database di-bind ke `127.0.0.1` saja. Akses dari luar lewat SSH tunnel:

```bash
ssh -N -L 5450:127.0.0.1:5450 user@server
# lalu di mesin lokal:
DATABASE_URL=postgresql://chat_admin:<password>@127.0.0.1:5450/web_chat
```

### Skema pada volume yang sudah ada

`db/init.sql` hanya dijalankan saat volume PostgreSQL masih kosong. Setelah ada
perubahan skema, terapkan manual (semua perintahnya `IF NOT EXISTS`):

```bash
docker compose exec -T db psql -U chat_admin -d web_chat < db/init.sql
```

### Backup

```bash
docker compose exec -T db pg_dump -U chat_admin -Fc web_chat > /path/backup/webchat-$(date +%F).dump
```

## Pengembangan lokal

Butuh Node 22+ dan PostgreSQL yang bisa dijangkau.

```bash
npm ci
cp .env.example .env
# Isi DATABASE_URL ke PostgreSQL lokal, JWT_SECRET bebas (mode dev)
npm run dev
```

Buka `http://localhost:3000`.

```bash
npm run lint
npm run build
```

## Catatan operasional

- **Presence**: `last_seen` hanya ditulis bila sudah lebih tua dari 60 detik
  (`PRESENCE_WRITE_INTERVAL_SECONDS` di `src/lib/auth.ts`), sehingga polling
  2 detik tidak menghasilkan satu `UPDATE` per request.
- **Rate limit**: login 10 percobaan/menit per IP, register 5/jam per IP. Disimpan
  in-memory; untuk multi-replica ganti penyimpanannya dengan Redis.
- **Skema** tidak lagi dibuat otomatis oleh aplikasi. Terapkan `db/init.sql`
  secara eksplisit, sehingga role database aplikasi tidak butuh hak `CREATE TABLE`.
