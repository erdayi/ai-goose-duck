import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await request.json();
  const { playerId, content, phase, audioUrl } = body;

  const game = await prisma.game.findUnique({ where: { id } });
  if (!game || game.status !== "playing") {
    return NextResponse.json({ error: "游戏不在进行中" }, { status: 400 });
  }

  const message = await prisma.gameMessage.create({
    data: {
      gameId: id,
      senderId: playerId,
      round: game.round,
      phase: phase || "debate",
      content,
      ...(audioUrl && { audioUrl }),
    },
    include: { sender: { select: { name: true, faction: true } } },
  });

  return NextResponse.json({ message });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const round = request.nextUrl.searchParams.get("round");

  const messages = await prisma.gameMessage.findMany({
    where: {
      gameId: id,
      ...(round ? { round: parseInt(round) } : {}),
    },
    orderBy: { createdAt: "asc" },
    include: { sender: { select: { name: true, faction: true } } },
  });

  return NextResponse.json({ messages });
}
