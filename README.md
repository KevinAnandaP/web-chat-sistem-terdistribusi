# Web Chat

Aplikasi chat berbasis web menggunakan Next.js, PostgreSQL, dan Docker.

## Menjalankan Cloud Database (VPS)

```bash
cp .env.example .env
# Sesuaikan POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB

docker compose -f docker-compose.db.yml up -d
```

## Menjalankan Aplikasi (Docker)

```bash
cp .env.example .env
# Isi DATABASE_URL dengan alamat Cloud PostgreSQL

docker compose up -d --build
```

Buka `http://localhost:3000`.

## Menjalankan Lokal (Development)

```bash
npm install
npm run dev
```
