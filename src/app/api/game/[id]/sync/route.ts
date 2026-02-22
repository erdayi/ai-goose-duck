import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * Batch-sync game state from client to DB.
 * Used by autoRun to persist progress so re-entering shows current state.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await request.json();
  const { round, phase, players, actions } = body as {
    round?: number;
    phase?: string;
    players?: Array<{ id: string; alive: boolean; tasks: string }>;
    actions?: Array<{ playerId: string; type: string; result: string; round: number }>;
  };

  const game = await prisma.game.findUnique({ where: { id } });
  if (!game) {
    return NextResponse.json({ error: "游戏不存在" }, { status: 404 });
  }

  // Update game round/phase
  if (round !== undefined || phase) {
    await prisma.game.update({
      where: { id },
      data: {
        ...(round !== undefined && { round }),
        ...(phase && { phase }),
      },
    });
  }

  // Batch update player states
  if (players && players.length > 0) {
    for (const p of players) {
      await prisma.gamePlayer.update({
        where: { id: p.id },
        data: { alive: p.alive, tasks: p.tasks },
      });
    }
  }

  // Batch create actions (skip system actions without valid playerId)
  if (actions && actions.length > 0) {
    const validActions = actions.filter((a) => a.playerId);
    if (validActions.length > 0) {
      await prisma.gameAction.createMany({
        data: validActions.map((a) => ({
          gameId: id,
          playerId: a.playerId,
          round: a.round,
          type: a.type,
          result: a.result,
        })),
      });
    }
  }

  return NextResponse.json({ ok: true });
}
