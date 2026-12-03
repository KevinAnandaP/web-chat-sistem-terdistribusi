import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * GET /api/health
 * Dipakai oleh Docker healthcheck dan untuk verifikasi koneksi database.
 */
export async function GET() {
  const startedAt = Date.now();
  try {
    const res = await getPool().query<{ ok: number }>("SELECT 1 AS ok");
    return NextResponse.json({
      status: "ok",
      database: res.rows[0]?.ok === 1 ? "reachable" : "unknown",
      nodeName: process.env.APP_NODE_NAME || "Local-App-Server",
      latencyMs: Date.now() - startedAt,
    });
  } catch (error) {
    console.error("Health check error:", error);
    return NextResponse.json(
      {
        status: "degraded",
        database: "unreachable",
        nodeName: process.env.APP_NODE_NAME || "Local-App-Server",
        latencyMs: Date.now() - startedAt,
      },
      { status: 503 }
    );
  }
}
