import { prisma } from "./prisma";
import { getValidAccessToken } from "./auth";

/**
 * Resolve the correct SecondMe access token for a player.
 * - Real user → their own token
 * - Bot → host's token
 */
export async function resolvePlayerToken(
  playerId: string,
  gameId: string
): Promise<string | null> {
  const player = await prisma.gamePlayer.findUnique({
    where: { id: playerId },
    include: { game: true },
  });

  if (!player || player.gameId !== gameId) return null;

  if (!player.isBot && player.userId) {
    return getValidAccessToken(player.userId);
  }

  // Bot: use the host's token
  return getValidAccessToken(player.game.hostUserId);
}
