import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * Force-finish a stuck game (status=playing).
 * Only the host can abandon.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const game = await prisma.game.findUnique({
    where: { id },
    include: { players: true },
  });
  if (!game) {
    return NextResponse.json({ error: "游戏不存在" }, { status: 404 });
  }
  if (game.hostUserId !== user.id) {
    return NextResponse.json({ error: "只有房主可以废弃游戏" }, { status: 403 });
  }
  if (game.status !== "playing") {
    return NextResponse.json({ error: "游戏不在进行中" }, { status: 400 });
  }

  await prisma.game.update({
    where: { id },
    data: {
      status: "finished",
      phase: "result",
      winnerFaction: "draw",
      summary: "游戏被房主中止",
    },
  });

  return NextResponse.json({ ok: true });
}
