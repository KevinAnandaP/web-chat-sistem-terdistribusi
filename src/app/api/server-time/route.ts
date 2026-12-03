import { NextResponse } from "next/server";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const res = await query<{ server_time: string; timezone: string }>(
      "SELECT CURRENT_TIMESTAMP AS server_time, current_setting('TIMEZONE') AS timezone"
    );

    return NextResponse.json({
      serverTime: res.rows[0].server_time,
      timezone: res.rows[0].timezone,
      nodeName: process.env.APP_NODE_NAME || "Local-App-Server",
    });
  } catch (error) {
    console.error("Server time error:", error);
    return NextResponse.json(
      { error: "Gagal mengambil waktu dari server database." },
      { status: 500 }
    );
  }
}
