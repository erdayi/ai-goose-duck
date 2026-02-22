import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  // Check if already checked in today
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (user.lastCheckinAt && user.lastCheckinAt >= todayStart) {
    return NextResponse.json({ error: "今日已签到" }, { status: 400 });
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      score: { increment: 5 },
      lastCheckinAt: now,
    },
  });

  return NextResponse.json({
    success: true,
    points: 5,
    newScore: updated.score,
  });
}
