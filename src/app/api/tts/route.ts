import { NextRequest, NextResponse } from "next/server";
import { resolvePlayerToken } from "@/lib/player-token";

const API_BASE_URL = process.env.SECONDME_API_BASE_URL!;

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { text, emotion, playerId, gameId } = body;

  if (!text || !playerId || !gameId) {
    return NextResponse.json({ error: "缺少参数" }, { status: 400 });
  }

  let accessToken: string | null = null;
  try {
    accessToken = await resolvePlayerToken(playerId, gameId);
  } catch {
    // token resolution failed
  }
  if (!accessToken) {
    return NextResponse.json({ error: "Token 无效", skip: true }, { status: 401 });
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/secondme/tts/generate`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: text.slice(0, 10000),
        ...(emotion && { emotion }),
      }),
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: `TTS API HTTP ${response.status}`, skip: true },
        { status: 502 }
      );
    }

    const result = await response.json();
    if (result.code !== 0 || !result.data) {
      console.warn("[TTS] API error:", result.code, result.message);
      return NextResponse.json(
        { error: result.message || "TTS 生成失败", skip: true },
        { status: 502 }
      );
    }

    // Return proxied URL to avoid browser CORS/network issues with CDN
    const proxyUrl = `/api/tts/proxy?url=${encodeURIComponent(result.data.url)}`;

    return NextResponse.json({
      url: proxyUrl,
      durationMs: result.data.durationMs,
    });
  } catch (err) {
    console.warn("[TTS] Service error:", err);
    return NextResponse.json({ error: "TTS 服务异常", skip: true }, { status: 502 });
  }
}
