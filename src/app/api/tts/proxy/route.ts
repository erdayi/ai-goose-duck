import { NextRequest, NextResponse } from "next/server";

const ALLOWED_HOST = "myqcloud.com";

export async function GET(request: NextRequest) {
  const url = request.nextUrl.searchParams.get("url");
  if (!url) {
    return NextResponse.json({ error: "缺少 url 参数" }, { status: 400 });
  }

  // Only proxy from trusted CDN domain
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.endsWith(ALLOWED_HOST)) {
      return NextResponse.json({ error: "不允许的域名" }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "无效 URL" }, { status: 400 });
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    const response = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    clearTimeout(timeout);

    if (!response.ok) {
      console.error("TTS proxy upstream error:", response.status, response.statusText);
      return NextResponse.json({ error: `上游错误: ${response.status}` }, { status: 502 });
    }

    const contentType = response.headers.get("Content-Type") || "audio/mpeg";

    // If upstream returned non-audio content, log and error
    if (!contentType.includes("audio") && !contentType.includes("octet-stream")) {
      const text = await response.text();
      console.error("TTS proxy: non-audio response:", contentType, text.slice(0, 200));
      return NextResponse.json({ error: "非音频响应" }, { status: 502 });
    }

    // Read the full body as ArrayBuffer to avoid streaming issues
    const buffer = await response.arrayBuffer();

    if (buffer.byteLength === 0) {
      console.error("TTS proxy: empty response body");
      return NextResponse.json({ error: "空响应" }, { status: 502 });
    }

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(buffer.byteLength),
        "Cache-Control": "public, max-age=86400",
        "Accept-Ranges": "bytes",
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("TTS proxy error:", message);
    return NextResponse.json({ error: "代理请求失败" }, { status: 502 });
  }
}
