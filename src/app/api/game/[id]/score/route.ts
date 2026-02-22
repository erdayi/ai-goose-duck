import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

interface BreakdownItem {
  label: string;
  points: number;
}

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const game = await prisma.game.findUnique({
    where: { id },
    include: {
      players: { include: { user: true } },
      actions: true,
    },
  });

  if (!game) {
    return NextResponse.json({ error: "游戏不存在" }, { status: 404 });
  }

  if (game.status !== "finished" || !game.winnerFaction) {
    return NextResponse.json({ error: "游戏尚未结束" }, { status: 400 });
  }

  // Fetch all votes for this game
  const allVotes = await prisma.vote.findMany({
    where: { gameId: id },
  });

  const scores: { playerId: string; playerName: string; delta: number; breakdown: BreakdownItem[] }[] = [];

  // 计算总回合数和总击杀数
  const totalKills = game.actions.filter((a) => a.type === "kill").length;
  const totalTasks = game.actions.filter((a) => a.type === "task").length;
  const maxRound = game.actions.reduce((max, a) => Math.max(max, a.round), 0);

  for (const player of game.players) {
    const breakdown: BreakdownItem[] = [];
    let delta = 0;

    // 胜利阵营：+10
    if (player.faction === game.winnerFaction) {
      breakdown.push({ label: "胜利阵营", points: 10 });
      delta += 10;
    } else if (player.faction !== "neutral") {
      // 失败阵营：-3
      breakdown.push({ label: "失败阵营", points: -3 });
      delta -= 3;
    }

    // 存活到最后：+3
    if (player.alive) {
      breakdown.push({ label: "存活到最后", points: 3 });
      delta += 3;
    }

    // 每次击杀：+5
    const kills = game.actions.filter(
      (a) => a.playerId === player.id && a.type === "kill"
    );
    if (kills.length > 0) {
      const pts = kills.length * 5;
      breakdown.push({ label: `击杀 x${kills.length}`, points: pts });
      delta += pts;
    }

    // 每完成1个任务：+2
    const tasks = game.actions.filter(
      (a) => a.playerId === player.id && a.type === "task"
    );
    if (tasks.length > 0) {
      const pts = tasks.length * 2;
      breakdown.push({ label: `完成任务 x${tasks.length}`, points: pts });
      delta += pts;
    }

    // 成功调查（警长）：+3
    const investigations = game.actions.filter(
      (a) => a.playerId === player.id && a.type === "investigate"
    );
    if (investigations.length > 0) {
      const pts = investigations.length * 3;
      breakdown.push({ label: `调查 x${investigations.length}`, points: pts });
      delta += pts;
    }

    // 成功破坏（破坏者）：+3
    const sabotages = game.actions.filter(
      (a) => a.playerId === player.id && a.type === "sabotage"
    );
    if (sabotages.length > 0) {
      const pts = sabotages.length * 3;
      breakdown.push({ label: `破坏 x${sabotages.length}`, points: pts });
      delta += pts;
    }

    // 投票正确（投出的人确实是鸭）：+2
    const playerVotes = allVotes.filter((v) => v.voterId === player.id && v.targetId);
    let correctVotes = 0;
    for (const v of playerVotes) {
      const target = game.players.find((p) => p.id === v.targetId);
      if (target && target.faction === "duck") {
        correctVotes++;
      }
    }
    if (correctVotes > 0) {
      const pts = correctVotes * 2;
      breakdown.push({ label: `正确投票 x${correctVotes}`, points: pts });
      delta += pts;
    }

    scores.push({
      playerId: player.id,
      playerName: player.name,
      delta,
      breakdown,
    });

    // Update user score (only for non-bot players with a linked user)
    if (!player.isBot && player.userId) {
      await prisma.user.update({
        where: { id: player.userId },
        data: { score: { increment: delta } },
      });
    }
  }

  // 游戏统计
  const goosePlayers = game.players.filter((p) => p.faction === "goose");
  const totalGooseTasks = goosePlayers.reduce((sum, p) => {
    const tasks = JSON.parse(p.tasks) as Array<{ name: string; done: boolean }>;
    return sum + tasks.length;
  }, 0);
  const doneGooseTasks = goosePlayers.reduce((sum, p) => {
    const tasks = JSON.parse(p.tasks) as Array<{ name: string; done: boolean }>;
    return sum + tasks.filter((t) => t.done).length;
  }, 0);

  return NextResponse.json({
    scores,
    stats: {
      totalRounds: maxRound,
      totalKills,
      totalTasks,
      taskCompletionRate: totalGooseTasks > 0 ? Math.round((doneGooseTasks / totalGooseTasks) * 100) : 0,
    },
  });
}
