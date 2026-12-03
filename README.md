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

Dump manual ke folder `backup/` di dalam project (retensi 14 berkas):

```bash
./scripts/backup.sh
./scripts/backup.sh /path/lain      # tujuan lain
```

#### Backup otomatis harian

`scripts/cron-backup.sh` membuat dump, **memverifikasi dump bisa dibaca**
(`pg_restore -l`), lalu menyimpannya di dua lokasi:

| Lokasi | Retensi | Tujuan |
| --- | --- | --- |
| `~/projects/Sister-Webchat/backup/` | 14 dump | akses cepat |
| `~/backups/sister-webchat/` | 30 dump | bertahan bila folder project dihapus |
| `~/backups/sister-webchat.log` | — | catatan tiap jalan |

> **Keterbatasan:** kedua folder di atas berada di disk yang sama (`/dev/sda2`).
> Backup ini melindungi dari kesalahan (dump rusak, folder terhapus, volume Docker
> terhapus, server reboot), **tetapi tidak melindungi bila disknya rusak atau
> mesinnya hilang**. Untuk itu diperlukan salinan ketiga di perangkat lain
> (cloud via `rclone`, atau tarik ke laptop lewat Tailscale).

Pasang sebagai cron milik user (bukan root):

```bash
chmod +x scripts/cron-backup.sh
crontab -e
# tambahkan: 17 3 * * * /home/velengio/projects/Sister-Webchat/scripts/cron-backup.sh
```

Uji tanpa menunggu jadwal:

```bash
./scripts/cron-backup.sh && tail -3 ~/backups/sister-webchat.log
```

Cek hasilnya berakhir dengan `OK`, bukan `GAGAL`.

#### Memulihkan dari dump

Restore ke database sementara dulu untuk memastikan isinya benar:

```bash
docker compose cp ~/backups/sister-webchat/webchat-XXXX.dump db:/tmp/r.dump
docker compose exec -T db psql -U chat_admin -d postgres -c "CREATE DATABASE restore_test;"
docker compose exec -T db pg_restore -U chat_admin -d restore_test /tmp/r.dump
docker compose exec -T db psql -U chat_admin -d restore_test -c "SELECT count(*) FROM messages;"
```

Setelah yakin, timpa database asli (aplikasi akan error sesaat):

```bash
docker compose exec -T db psql -U chat_admin -d postgres -c "DROP DATABASE web_chat WITH (FORCE);"
docker compose exec -T db psql -U chat_admin -d postgres -c "CREATE DATABASE web_chat OWNER chat_admin;"
docker compose cp ~/backups/sister-webchat/webchat-XXXX.dump db:/tmp/r.dump
docker compose exec -T db pg_restore -U chat_admin -d web_chat /tmp/r.dump
docker compose restart app
```

Catatan: `pg_restore` di container menerima stdin hanya lewat pipe (`cat file | ...`),
bukan redirect (`... < file`). Skrip sudah memakai bentuk pipe.

#### Yang TIDAK tercakup backup

Dump hanya berisi tabel `users` dan `messages`. `.env` (berisi `JWT_SECRET` dan
`POSTGRES_PASSWORD`) tidak ikut. **Tanpa `JWT_SECRET` yang sama, semua sesi login
yang ada menjadi tidak valid** setelah restore — user cukup login ulang, tetapi
simpan salinan `.env` di tempat aman (misalnya password manager) secara terpisah.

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
