import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkWinCondition } from "@/lib/game-engine";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await request.json();
  const { playerId, type, target } = body;

  const game = await prisma.game.findUnique({
    where: { id },
    include: { players: true },
  });

  if (!game || game.status !== "playing") {
    return NextResponse.json({ error: "游戏不在进行中" }, { status: 400 });
  }

  const player = game.players.find((p) => p.id === playerId);
  if (!player || !player.alive) {
    return NextResponse.json({ error: "玩家不存在或已被淘汰" }, { status: 400 });
  }

  let result = "";

  switch (type) {
    case "kill": {
      if (player.faction !== "duck" && player.role !== "警长" && player.role !== "连环杀手") {
        return NextResponse.json({ error: "该角色无法执行刀人操作" }, { status: 400 });
      }
      const targetPlayer = game.players.find((p) => p.id === target && p.alive);
      if (!targetPlayer) {
        return NextResponse.json({ error: "目标玩家不存在" }, { status: 400 });
      }
      await prisma.gamePlayer.update({
        where: { id: target },
        data: { alive: false },
      });
      result = `${player.name} 刀杀了 ${targetPlayer.name}`;
      break;
    }
    case "task": {
      const tasks = JSON.parse(player.tasks) as Array<{ name: string; done: boolean }>;
      const undone = tasks.find((t) => !t.done);
      if (undone) {
        undone.done = true;
        await prisma.gamePlayer.update({
          where: { id: playerId },
          data: { tasks: JSON.stringify(tasks) },
        });
        result = `${player.name} 完成了任务: ${undone.name}`;
      }
      break;
    }
    case "sabotage": {
      if (player.faction !== "duck") {
        return NextResponse.json({ error: "只有鸭阵营可以破坏" }, { status: 400 });
      }
      result = `${player.name} 破坏了设施`;
      break;
    }
    case "report": {
      await prisma.game.update({
        where: { id },
        data: { phase: "meeting" },
      });
      result = `${player.name} 发现了尸体并报告！进入开会阶段`;
      break;
    }
    case "ring_bell": {
      await prisma.game.update({
        where: { id },
        data: { phase: "meeting" },
      });
      result = `${player.name} 摇了铃！紧急开会`;
      break;
    }
    default:
      return NextResponse.json({ error: "未知操作类型" }, { status: 400 });
  }

  const action = await prisma.gameAction.create({
    data: {
      gameId: id,
      playerId,
      round: game.round,
      type,
      target,
      result,
    },
  });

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
  }

  return NextResponse.json({ action, result, winResult });
}
