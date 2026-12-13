import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.BACKUP_PORT || 4000);
const HOST = process.env.BACKUP_BIND_ADDR || "0.0.0.0";
const DATA_DIR = process.env.BACKUP_DATA_DIR || path.join(__dirname, "data");
const API_KEY = process.env.BACKUP_API_KEY || "";
const MAX_BODY_BYTES = 10 * 1024 * 1024; // 10 MB per user snapshot

const USERNAME_RE = /^[a-z0-9_.-]{3,30}$/;

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function isAuthorized(req) {
  if (!API_KEY) return true;
  return req.headers["x-backup-key"] === API_KEY;
}

function backupFilePath(username) {
  return path.join(DATA_DIR, `${username}.json`);
}

async function readBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) {
      throw new Error("PAYLOAD_TOO_LARGE");
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

await fs.mkdir(DATA_DIR, { recursive: true });

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = url.pathname;

    if (req.method === "GET" && pathname === "/health") {
      return sendJson(res, 200, { status: "ok", storageDir: DATA_DIR });
    }

    if (!isAuthorized(req)) {
      return sendJson(res, 401, { error: "Kunci akses backup tidak valid." });
    }

    // GET /backups/:username/meta
    const metaMatch = pathname.match(/^\/backups\/([^/]+)\/meta$/);
    if (req.method === "GET" && metaMatch) {
      const username = decodeURIComponent(metaMatch[1]).toLowerCase();
      if (!USERNAME_RE.test(username)) {
        return sendJson(res, 400, { error: "Username tidak valid." });
      }

      const file = backupFilePath(username);
      try {
        const [raw, stat] = await Promise.all([
          fs.readFile(file, "utf8"),
          fs.stat(file),
        ]);
        const data = JSON.parse(raw);
        return sendJson(res, 200, {
          exists: true,
          backedUpAt: data.backedUpAt ?? null,
          messageCount: Array.isArray(data.messages) ? data.messages.length : 0,
          sizeBytes: stat.size,
        });
      } catch (err) {
        if (err && err.code === "ENOENT") {
          return sendJson(res, 200, {
            exists: false,
            backedUpAt: null,
            messageCount: 0,
            sizeBytes: 0,
          });
        }
        throw err;
      }
    }

    // GET or PUT /backups/:username
    const userMatch = pathname.match(/^\/backups\/([^/]+)$/);
    if (userMatch) {
      const username = decodeURIComponent(userMatch[1]).toLowerCase();
      if (!USERNAME_RE.test(username)) {
        return sendJson(res, 400, { error: "Username tidak valid." });
      }

      const file = backupFilePath(username);

      if (req.method === "GET") {
        try {
          const raw = await fs.readFile(file, "utf8");
          const data = JSON.parse(raw);
          return sendJson(res, 200, data);
        } catch (err) {
          if (err && err.code === "ENOENT") {
            return sendJson(res, 404, { error: "Belum ada cadangan untuk akun ini." });
          }
          throw err;
        }
      }

      if (req.method === "PUT") {
        let rawBody;
        try {
          rawBody = await readBody(req);
        } catch (err) {
          if (err && err.message === "PAYLOAD_TOO_LARGE") {
            return sendJson(res, 413, { error: "Ukuran cadangan terlalu besar." });
          }
          throw err;
        }

        let payload;
        try {
          payload = JSON.parse(rawBody);
        } catch {
          return sendJson(res, 400, { error: "Format JSON tidak valid." });
        }

        if (!payload || !payload.user || !Array.isArray(payload.messages)) {
          return sendJson(res, 400, { error: "Struktur data cadangan tidak lengkap." });
        }

        const serialized = JSON.stringify(payload, null, 2);
        const tmpFile = `${file}.${Date.now()}.tmp`;
        await fs.writeFile(tmpFile, serialized, "utf8");
        await fs.rename(tmpFile, file);

        const sizeBytes = Buffer.byteLength(serialized, "utf8");
        console.log(
          `[backup-storage] Saved @${username} (${payload.messages.length} pesan, ${sizeBytes} B)`
        );

        return sendJson(res, 200, {
          ok: true,
          backedUpAt: payload.backedUpAt ?? null,
          messageCount: payload.messages.length,
          sizeBytes,
        });
      }
    }

    return sendJson(res, 404, { error: "Endpoint tidak ditemukan." });
  } catch (err) {
    console.error("[backup-storage] Error:", err);
    return sendJson(res, 500, { error: "Terjadi kesalahan pada Backup Storage." });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[backup-storage] Berjalan di http://${HOST}:${PORT}`);
  console.log(`[backup-storage] Folder penyimpanan: ${DATA_DIR}`);
});
