import { NextResponse } from "next/server";
import { getCurrentUser, fetchUserShades } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const shades = await fetchUserShades(user.accessToken);
    // Normalize field names for frontend
    const normalized = shades.map((s) => ({
      name: s.shadeName || (s as Record<string, string>).name || "",
      icon: s.shadeIcon,
      description: s.shadeDescription || (s as Record<string, string>).description,
    }));
    return NextResponse.json({ code: 0, data: { shades: normalized } });
  } catch (error) {
    console.error("Fetch shades error:", error);
    return NextResponse.json({ error: "获取兴趣标签失败" }, { status: 500 });
  }
}
