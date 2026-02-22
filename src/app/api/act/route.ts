import { NextRequest, NextResponse } from "next/server";
import { getValidAccessToken } from "@/lib/auth";
import { resolvePlayerToken } from "@/lib/player-token";
import { cookies } from "next/headers";

const API_BASE_URL = process.env.SECONDME_API_BASE_URL!;

export async function POST(request: NextRequest) {
  const body = await request.json();

  let accessToken: string | null = null;

  // Per-player token resolution (multi-user mode)
  if (body.playerId && body.gameId) {
    accessToken = await resolvePlayerToken(body.playerId, body.gameId);
  } else {
    // Fallback: cookie-based auth (backwards compat)
    const cookieStore = await cookies();
    const userId = cookieStore.get("user_id")?.value;
    if (userId) {
      accessToken = await getValidAccessToken(userId);
    }
  }

  if (!accessToken) {
    return NextResponse.json({ error: "Token 无效" }, { status: 401 });
  }

  const response = await fetch(`${API_BASE_URL}/api/secondme/act/stream`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: body.message,
      actionControl: body.actionControl,
      sessionId: body.sessionId,
      systemPrompt: body.systemPrompt,
    }),
  });

  if (!response.ok || !response.body) {
    return NextResponse.json({ error: "Act 请求失败" }, { status: 500 });
  }

  return new NextResponse(response.body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
