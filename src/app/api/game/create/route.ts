import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { DEFAULT_CONFIG, type GameConfig } from "@/lib/game-engine";

function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const body = await request.json();
  const gameName = body.name || `${user.name || "玩家"}的鹅鸭杀`;
  const playerCount = Math.min(20, Math.max(4, body.playerCount || 8));
  const mode = body.mode === "pure" ? "pure" : "mixed";

  const config: GameConfig = {
    ...DEFAULT_CONFIG,
    playerCount,
    gooseRatio: body.gooseRatio || DEFAULT_CONFIG.gooseRatio,
    duckRatio: body.duckRatio || DEFAULT_CONFIG.duckRatio,
    neutralRatio: body.neutralRatio || DEFAULT_CONFIG.neutralRatio,
  };

  // Generate a unique invite code
  let inviteCode = generateInviteCode();
  for (let i = 0; i < 5; i++) {
    const existing = await prisma.game.findUnique({ where: { inviteCode } });
    if (!existing) break;
    inviteCode = generateInviteCode();
  }

  const game = await prisma.game.create({
    data: {
      name: gameName,
      mode,
      status: "waiting",
      phase: "lobby",
      config: JSON.stringify(config),
      hostUserId: user.id,
      inviteCode,
      players: {
        create: [
          {
            name: user.name || "房主",
            userId: user.id,
            isBot: false,
            faction: "pending",
            role: "pending",
          },
        ],
      },
    },
    include: {
      players: { include: { user: true } },
    },
  });

  return NextResponse.json({ game });
}
