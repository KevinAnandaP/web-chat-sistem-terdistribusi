# SisTer Chat — Web Chat Sistem Terdistribusi

Aplikasi pertukaran pesan berbasis arsitektur **Client-Server (HTTP)** yang mengadaptasi konsep arsitektur **WhatsApp**, menggunakan **Next.js (App Router)** sebagai Application Server + Client Web UI, **PostgreSQL 16** sebagai Cloud Database utama, dan **Docker** untuk deployment di VPS maupun perangkat masing-masing anggota.

## Arsitektur

- **Client / User + Application Server (3–4 anggota):** Setiap anggota menjalankan container Next.js sendiri di perangkat masing-masing (port `3000`) menggunakan `docker-compose.yml`.
- **Protokol Komunikasi:** Seluruh pertukaran data antara Client dan Application Server menggunakan **HTTP** (`/api/auth/*`, `/api/users`, `/api/messages`, `/api/profile`, `/api/server-time`).
- **Cloud Database Utama (1 VPS):** Satu instance PostgreSQL (`docker-compose.db.yml`) sebagai penyimpanan utama bersama dan **acuan sinkronisasi waktu sistem** (`CURRENT_TIMESTAMP` server Cloud DB).
- **Privasi & Keamanan:**
  - Login menggunakan `username`/`email` dan `password` (hash `bcryptjs`, sesi JWT pada `HttpOnly` cookie).
  - Data pribadi (`email`, `phone`, `private_note`) dan riwayat chat terisolasi per user—user lain tidak dapat melihat atau mengakses data pribadi maupun percakapan orang lain.

---

## Cara Menjalankan

### 1. Pengelola Cloud Database (di VPS)

```bash
cp .env.example .env
# Edit .env: atur POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB, CLOUD_TZ

docker compose -f docker-compose.db.yml up -d
```

Pastikan port PostgreSQL (`5432` atau sesuai `POSTGRES_PORT`) terbuka di firewall VPS untuk IP anggota kelompok.

### 2. Anggota Client/User + Application Server (di Laptop Masing-Masing)

Tidak perlu menjalankan database lokal. Cukup arahkan `.env` ke Cloud PostgreSQL di VPS:

```bash
cp .env.example .env
# Edit .env:
#   DATABASE_URL=postgresql://<USER>:<PASS>@<IP_VPS>:5432/<DB_NAME>
#   JWT_SECRET=<secret_key_minimal_32_karakter>
#   APP_NODE_NAME=AppServer-User1

docker compose up -d --build
```

Buka browser dan akses: **http://localhost:3000**

### 3. Mode Development Lokal (Tanpa Docker)

```bash
npm install
cp .env.example .env
# Isi DATABASE_URL ke Cloud PostgreSQL atau PostgreSQL lokal
npm run dev
```

---

## Poin Verifikasi Presentasi

1. **Multi Application Server:** Jalankan container di 3–4 laptop berbeda dengan `APP_NODE_NAME` berbeda (`AppServer-User1`, `AppServer-User2`, dst.) yang semuanya mengarah ke 1 Cloud PostgreSQL di VPS.
2. **Sinkronisasi Waktu Cloud DB:** Jam di header atas dan timestamp setiap pesan diambil langsung dari `CURRENT_TIMESTAMP` PostgreSQL Cloud (meski jam lokal laptop diubah, timestamp pesan tetap mengikuti server Cloud).
3. **Isolasi Data Pribadi:** Data di modal **Profil & Data Pribadi** (`email`, `phone`, `private_note`) hanya dikirim oleh `/api/auth/me` dan `/api/profile` untuk pemilik sesi; `/api/users` dan `/api/messages` tidak pernah mengekspos data pribadi atau chat milik user lain.
