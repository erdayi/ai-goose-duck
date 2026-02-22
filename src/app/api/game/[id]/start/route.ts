import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  assignFactionRoles,
  generateTasks,
  generateBotSlots,
  type GameConfig,
} from "@/lib/game-engine";

export async function POST(
  _request: NextRequest,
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
    return NextResponse.json({ error: "只有房主可以开始游戏" }, { status: 403 });
  }

  if (game.status !== "waiting" || game.phase !== "lobby") {
    return NextResponse.json({ error: "游戏已开始或已结束" }, { status: 400 });
  }

  const config = JSON.parse(game.config) as GameConfig;
  const humanPlayers = game.players.filter((p) => !p.isBot);

  // In pure mode, need all slots filled by humans
  if (game.mode === "pure" && humanPlayers.length < config.playerCount) {
    return NextResponse.json(
      { error: `纯真人模式需要 ${config.playerCount} 名玩家，当前 ${humanPlayers.length} 人` },
      { status: 400 }
    );
  }

  // In mixed mode, fill remaining slots — prefer real users' SecondMe, then bots
  let slotsToFill = config.playerCount - humanPlayers.length;
  if (slotsToFill > 0 && game.mode === "mixed") {
    const existingUserIds = game.players
      .filter((p) => p.userId)
      .map((p) => p.userId!);

    // Find real users whose SecondMe can be matched in
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const matchableUsers = await prisma.user.findMany({
      where: {
        id: { notIn: existingUserIds },
        tokenExpiresAt: { gt: thirtyDaysAgo }, // refresh token still valid
        gamePlayers: {
          none: {
            game: { status: "playing" },
          },
        },
      },
      take: slotsToFill,
      orderBy: { updatedAt: "desc" },
    });

    // Shuffle and pick
    const shuffled = matchableUsers.sort(() => Math.random() - 0.5);
    const matchedUsers = shuffled.slice(0, slotsToFill);

    if (matchedUsers.length > 0) {
      await prisma.gamePlayer.createMany({
        data: matchedUsers.map((u) => ({
          gameId: id,
          userId: u.id,
          name: u.name || "匹配玩家",
          isBot: false,
          faction: "pending",
          role: "pending",
        })),
      });
      slotsToFill -= matchedUsers.length;
    }

    // Fill remaining with bots
    if (slotsToFill > 0) {
      const allNames = [
        ...humanPlayers.map((p) => p.name),
        ...matchedUsers.map((u) => u.name || "匹配玩家"),
      ];
      const bots = generateBotSlots(slotsToFill, allNames);
      await prisma.gamePlayer.createMany({
        data: bots.map((b) => ({
          gameId: id,
          name: b.name,
          isBot: true,
          faction: "pending",
          role: "pending",
        })),
      });
    }
  }

  // Re-fetch all players (including newly created bots)
  const allPlayers = await prisma.gamePlayer.findMany({
    where: { gameId: id },
  });

  // Assign faction/role to all players
  const roleAssignments = assignFactionRoles(allPlayers.length, config);

  for (let i = 0; i < allPlayers.length; i++) {
    const assignment = roleAssignments[i];
    const tasks = generateTasks(assignment.role);
    await prisma.gamePlayer.update({
      where: { id: allPlayers[i].id },
      data: {
        faction: assignment.faction,
        role: assignment.role,
        tasks: JSON.stringify(tasks.map((t) => ({ name: t, done: false }))),
        position: "大厅",
      },
    });
  }

  const updated = await prisma.game.update({
    where: { id },
    data: {
      status: "playing",
      phase: "action",
      round: 1,
    },
    include: {
      players: { include: { user: true } },
    },
  });

  return NextResponse.json({ game: updated });
}
