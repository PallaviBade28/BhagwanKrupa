import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const body = await request.json();
    const channel = body?.channel;
    const args = Array.isArray(body?.args) ? body.args : [];
    if (!channel || typeof channel !== "string") {
      return NextResponse.json({ error: "channel required" }, { status: 400 });
    }
    const { handleIpc } = require("../../../lib/ipcHandlers");
    const result = await handleIpc(channel, args);
    return NextResponse.json({ result });
  } catch (e) {
    console.error("[api/ipc]", e);
    return NextResponse.json(
      { error: e?.message || "Server error" },
      { status: 500 }
    );
  }
}
