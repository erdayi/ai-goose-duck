import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const game = await prisma.game.findUnique({
    where: { id },
    include: {
      players: {
        orderBy: { name: "asc" },
        include: {
          user: { select: { id: true, name: true, avatarUrl: true } },
        },
      },
      messages: {
        orderBy: { createdAt: "asc" },
        include: { sender: { select: { name: true, faction: true } } },
      },
      actions: {
        orderBy: { createdAt: "asc" },
        include: { player: { select: { name: true } } },
      },
    },
  });

  if (!game) {
    return NextResponse.json({ error: "游戏不存在" }, { status: 404 });
  }

  // Load votes separately (Vote has gameId but no Game relation)
  const votes = await prisma.vote.findMany({
    where: { gameId: id },
    orderBy: { round: "asc" },
    include: {
      voter: { select: { name: true } },
      target: { select: { id: true, name: true } },
    },
  });

  return NextResponse.json({ game: { ...game, votes } });
}

/** PATCH - update game status (e.g. mark finished) */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await request.json();
  const { status, phase, round, winnerFaction, summary } = body;

  const game = await prisma.game.findUnique({ where: { id } });
  if (!game) {
    return NextResponse.json({ error: "游戏不存在" }, { status: 404 });
  }

  const updated = await prisma.game.update({
    where: { id },
    data: {
      ...(status && { status }),
      ...(phase && { phase }),
      ...(round !== undefined && { round }),
      ...(winnerFaction && { winnerFaction }),
      ...(summary && { summary }),
    },
  });

  return NextResponse.json({ game: updated });
}
