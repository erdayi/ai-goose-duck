import { cookies } from "next/headers";
import { prisma } from "./prisma";

const API_BASE_URL = process.env.SECONDME_API_BASE_URL!;
const OAUTH_URL = process.env.SECONDME_OAUTH_URL!;
const TOKEN_ENDPOINT = process.env.SECONDME_TOKEN_ENDPOINT!;
const REFRESH_ENDPOINT = process.env.SECONDME_REFRESH_ENDPOINT!;
const CLIENT_ID = process.env.SECONDME_CLIENT_ID!;
const CLIENT_SECRET = process.env.SECONDME_CLIENT_SECRET!;
const REDIRECT_URI = process.env.SECONDME_REDIRECT_URI!;

export function getAuthUrl(returnTo?: string) {
  const state = returnTo
    ? JSON.stringify({ nonce: crypto.randomUUID(), returnTo })
    : crypto.randomUUID();
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    scope: "user.info user.info.shades chat voice",
    state,
  });
  return `${OAUTH_URL}?${params.toString()}`;
}

export async function exchangeCodeForToken(code: string) {
  const response = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: REDIRECT_URI,
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
    }),
  });

  const result = await response.json();
  if (result.code !== 0 || !result.data) {
    throw new Error(`Token exchange failed: ${result.message || "Unknown error"}`);
  }

  return result.data as {
    accessToken: string;
    refreshToken: string;
    tokenType: string;
    expiresIn: number;
    scope: string[];
  };
}

export async function refreshAccessToken(refreshToken: string) {
  const response = await fetch(REFRESH_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
    }),
  });

  const result = await response.json();
  if (result.code !== 0 || !result.data) {
    throw new Error(`Token refresh failed: ${result.message || "Unknown error"}`);
  }

  return result.data as {
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
  };
}

export async function fetchUserInfo(accessToken: string) {
  const response = await fetch(`${API_BASE_URL}/api/secondme/user/info`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const result = await response.json();
  if (result.code !== 0 || !result.data) {
    throw new Error(`Failed to fetch user info: ${result.message || "Unknown error"}`);
  }

  const data = result.data as {
    email?: string;
    name?: string;
    avatar?: string;
    avatarUrl?: string;
    bio?: string;
    selfIntroduction?: string;
    route?: string;
  };
  // API returns `avatar` field, normalize to `avatarUrl`
  return { ...data, avatarUrl: data.avatar || data.avatarUrl };
}

export async function fetchUserShades(accessToken: string) {
  const response = await fetch(`${API_BASE_URL}/api/secondme/user/shades`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const result = await response.json();
  if (result.code !== 0 || !result.data) {
    throw new Error(`Failed to fetch shades: ${result.message || "Unknown error"}`);
  }

  const shades = Array.isArray(result.data) ? result.data : (result.data.shades || []);
  return shades as Array<{
    shadeName: string;
    shadeIcon?: string;
    shadeDescription?: string;
  }>;
}

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const userId = cookieStore.get("user_id")?.value;
  if (!userId) return null;

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return null;

  // Check if token is expired and refresh if needed
  if (user.tokenExpiresAt < new Date()) {
    try {
      const tokenData = await refreshAccessToken(user.refreshToken);
      const updated = await prisma.user.update({
        where: { id: user.id },
        data: {
          accessToken: tokenData.accessToken,
          refreshToken: tokenData.refreshToken,
          tokenExpiresAt: new Date(Date.now() + tokenData.expiresIn * 1000),
        },
      });
      return updated;
    } catch {
      return null;
    }
  }

  return user;
}

export async function getValidAccessToken(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return null;

  if (user.tokenExpiresAt < new Date()) {
    try {
      const tokenData = await refreshAccessToken(user.refreshToken);
      await prisma.user.update({
        where: { id: user.id },
        data: {
          accessToken: tokenData.accessToken,
          refreshToken: tokenData.refreshToken,
          tokenExpiresAt: new Date(Date.now() + tokenData.expiresIn * 1000),
        },
      });
      return tokenData.accessToken;
    } catch {
      return null;
    }
  }

  return user.accessToken;
}
