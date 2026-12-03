import { Pool, QueryResult, QueryResultRow } from "pg";

declare global {
  var __pgPool: Pool | undefined;
}

/**
 * Mode SSL dibaca dari DATABASE_SSL:
 *   disable      -> tanpa SSL (default; dipakai bila app & DB satu docker network)
 *   require      -> SSL tanpa verifikasi sertifikat
 *   verify-full  -> SSL + verifikasi CA (butuh DATABASE_SSL_CA)
 * Nilai "true"/"false" lama tetap diterima demi kompatibilitas.
 */
function resolveSsl(): false | { rejectUnauthorized: boolean; ca?: string } {
  const mode = (process.env.DATABASE_SSL ?? "disable").trim().toLowerCase();

  if (mode === "" || mode === "false" || mode === "disable" || mode === "off") {
    return false;
  }

  if (mode === "require" || mode === "true" || mode === "on") {
    return { rejectUnauthorized: false };
  }

  if (mode === "verify-full" || mode === "verify_ca" || mode === "verify-ca") {
    const ca = process.env.DATABASE_SSL_CA;
    if (!ca) {
      throw new Error(
        "DATABASE_SSL=verify-full memerlukan DATABASE_SSL_CA berisi sertifikat CA dari provider database."
      );
    }
    return { rejectUnauthorized: true, ca };
  }

  throw new Error(
    `Nilai DATABASE_SSL tidak dikenal: "${mode}". Gunakan disable, require, atau verify-full.`
  );
}

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL belum diatur. Salin .env.example menjadi .env lalu isi koneksi PostgreSQL."
    );
  }

  const pool = new Pool({
    connectionString,
    ssl: resolveSsl(),
    max: Number(process.env.DATABASE_POOL_MAX ?? 10),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });

  // Tanpa handler ini, error pada koneksi idle akan melempar event 'error'
  // yang tidak tertangani dan mematikan proses Node.
  pool.on("error", (err) => {
    console.error("PostgreSQL idle client error:", err.message);
  });

  return pool;
}

export function getPool(): Pool {
  if (!global.__pgPool) {
    global.__pgPool = createPool();
  }
  return global.__pgPool;
}

/**
 * Jalankan query dengan parameter terikat. Skema database tidak dibuat di sini:
 * skema dikelola lewat db/init.sql agar hanya ada satu sumber kebenaran.
 */
export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}
