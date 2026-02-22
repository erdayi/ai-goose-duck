import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const games = await prisma.game.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      players: {
        select: { id: true, name: true, alive: true, faction: true, isBot: true },
      },
      _count: { select: { players: true } },
    },
  });

  return NextResponse.json({
    games: games.map((g) => {
      const config = JSON.parse(g.config) as { playerCount: number };
      return {
        id: g.id,
        name: g.name,
        mode: g.mode,
        status: g.status,
        phase: g.phase,
        round: g.round,
        inviteCode: g.inviteCode,
        playerCount: g._count.players,
        maxPlayers: config.playerCount,
        humanPlayerCount: g.players.filter((p) => !p.isBot).length,
        winnerFaction: g.winnerFaction,
        createdAt: g.createdAt,
      };
    }),
  });
}
