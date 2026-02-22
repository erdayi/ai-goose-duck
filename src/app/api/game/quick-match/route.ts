import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  DEFAULT_CONFIG,
  assignFactionRoles,
  generateTasks,
  generateBotSlots,
  type GameConfig,
} from "@/lib/game-engine";

function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export async function POST() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const config: GameConfig = { ...DEFAULT_CONFIG };

  let inviteCode = generateInviteCode();
  for (let i = 0; i < 5; i++) {
    const existing = await prisma.game.findUnique({ where: { inviteCode } });
    if (!existing) break;
    inviteCode = generateInviteCode();
  }

  // Create the game with the current user
  const game = await prisma.game.create({
    data: {
      name: `${user.name || "玩家"}的快速匹配`,
      mode: "mixed",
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
  });

  // Match real users' SecondMe to fill remaining slots
  const slotsToFill = config.playerCount - 1; // minus the host
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const matchableUsers = await prisma.user.findMany({
    where: {
      id: { not: user.id },
      tokenExpiresAt: { gt: thirtyDaysAgo }, // refresh token still valid
      gamePlayers: {
        none: {
          game: { status: "playing" },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  // Shuffle and pick up to slotsToFill
  const shuffled = matchableUsers.sort(() => Math.random() - 0.5);
  const matchedUsers = shuffled.slice(0, slotsToFill);
  let remainingSlots = slotsToFill;

  if (matchedUsers.length > 0) {
    await prisma.gamePlayer.createMany({
      data: matchedUsers.map((u) => ({
        gameId: game.id,
        userId: u.id,
        name: u.name || "匹配玩家",
        isBot: false,
        faction: "pending",
        role: "pending",
      })),
    });
    remainingSlots -= matchedUsers.length;
  }

  // Fill any remaining slots with bots as fallback
  if (remainingSlots > 0) {
    const usedNames = [
      user.name || "房主",
      ...matchedUsers.map((u) => u.name || "匹配玩家"),
    ];
    const bots = generateBotSlots(remainingSlots, usedNames);
    await prisma.gamePlayer.createMany({
      data: bots.map((b) => ({
        gameId: game.id,
        name: b.name,
        isBot: true,
        faction: "pending",
        role: "pending",
      })),
    });
  }

  // Auto-start: assign factions/roles and set game to playing
  const allPlayers = await prisma.gamePlayer.findMany({
    where: { gameId: game.id },
  });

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

  await prisma.game.update({
    where: { id: game.id },
    data: {
      status: "playing",
      phase: "action",
      round: 1,
    },
  });

  return NextResponse.json({ gameId: game.id });
}
