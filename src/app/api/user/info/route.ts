import { NextResponse } from "next/server";
import { getCurrentUser, fetchUserInfo } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const info = await fetchUserInfo(user.accessToken);
    // Sync avatar back to DB if changed
    if (info.avatarUrl && info.avatarUrl !== user.avatarUrl) {
      await prisma.user.update({
        where: { id: user.id },
        data: { avatarUrl: info.avatarUrl },
      });
    }
    return NextResponse.json({ code: 0, data: info });
  } catch (error) {
    console.error("Fetch user info error:", error);
    return NextResponse.json({ error: "获取用户信息失败" }, { status: 500 });
  }
}
