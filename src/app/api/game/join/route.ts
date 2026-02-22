import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const body = await request.json();
  const { gameId } = body;

  if (!gameId) {
    return NextResponse.json({ error: "缺少 gameId" }, { status: 400 });
  }

  const game = await prisma.game.findUnique({
    where: { id: gameId },
    include: { players: true },
  });

  if (!game) {
    return NextResponse.json({ error: "游戏不存在" }, { status: 404 });
  }

  if (game.phase !== "lobby") {
    return NextResponse.json({ error: "游戏已开始，无法加入" }, { status: 400 });
  }

  const config = JSON.parse(game.config) as { playerCount: number };
  const humanPlayers = game.players.filter((p) => !p.isBot);
  if (humanPlayers.length >= config.playerCount) {
    return NextResponse.json({ error: "房间已满" }, { status: 400 });
  }

  // Check if user already joined
  const existing = game.players.find((p) => p.userId === user.id);
  if (existing) {
    return NextResponse.json({ player: existing });
  }

  const player = await prisma.gamePlayer.create({
    data: {
      gameId,
      userId: user.id,
      name: user.name || "玩家",
      isBot: false,
      faction: "pending",
      role: "pending",
    },
    include: { user: true },
  });

  return NextResponse.json({ player });
}
