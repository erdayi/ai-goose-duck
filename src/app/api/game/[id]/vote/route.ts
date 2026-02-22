import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { tallyVotes, checkWinCondition } from "@/lib/game-engine";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await request.json();
  const { voterId, targetId } = body;

  const game = await prisma.game.findUnique({ where: { id } });
  if (!game || game.status !== "playing") {
    return NextResponse.json({ error: "游戏不在进行中" }, { status: 400 });
  }

  const vote = await prisma.vote.upsert({
    where: {
      gameId_round_voterId: {
        gameId: id,
        round: game.round,
        voterId,
      },
    },
    update: { targetId },
    create: {
      gameId: id,
      round: game.round,
      voterId,
      targetId,
    },
  });

  return NextResponse.json({ vote });
}

// 结算投票
export async function PUT(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const game = await prisma.game.findUnique({ where: { id } });
  if (!game || game.status !== "playing") {
    return NextResponse.json({ error: "游戏不在进行中" }, { status: 400 });
  }

  const result = await tallyVotes(id, game.round);

  if (result.exiledId) {
    const exiled = await prisma.gamePlayer.update({
      where: { id: result.exiledId },
      data: { alive: false },
    });

    // 记录放逐行动
    await prisma.gameAction.create({
      data: {
        gameId: id,
        playerId: result.exiledId,
        round: game.round,
        type: "exiled",
        result: `${exiled.name}（${exiled.faction === "goose" ? "鹅" : exiled.faction === "duck" ? "鸭" : "中立"} - ${exiled.role}）被投票放逐`,
      },
    });
  }

  // 检查胜负
  const winResult = await checkWinCondition(id);
  if (winResult) {
    await prisma.game.update({
      where: { id },
      data: {
        status: "finished",
        phase: "result",
        winnerFaction: winResult.winner,
        summary: winResult.reason,
      },
    });
  } else {
    // 进入下一轮行动阶段
    await prisma.game.update({
      where: { id },
      data: {
        phase: "action",
        round: game.round + 1,
      },
    });
  }

  return NextResponse.json({ result, winResult });
}
