import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const gamePlayers = await prisma.gamePlayer.findMany({
    where: { userId: user.id },
    include: { game: true },
  });

  const finishedGames = gamePlayers.filter((gp) => gp.game.status === "finished");
  const totalGames = finishedGames.length;
  const wins = finishedGames.filter((gp) => gp.game.winnerFaction === gp.faction).length;
  const winRate = totalGames > 0 ? Math.round((wins / totalGames) * 100) : 0;

  return NextResponse.json({ totalGames, wins, winRate });
}
