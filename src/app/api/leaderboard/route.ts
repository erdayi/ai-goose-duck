import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const leaderboard = await prisma.user.findMany({
    orderBy: { score: "desc" },
    take: 20,
    select: { id: true, name: true, avatarUrl: true, score: true },
  });

  return NextResponse.json({ leaderboard });
}
