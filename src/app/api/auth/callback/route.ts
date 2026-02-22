import { NextRequest, NextResponse } from "next/server";
import { exchangeCodeForToken, fetchUserInfo } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const stateParam = request.nextUrl.searchParams.get("state") || "";

  if (!code) {
    return NextResponse.redirect(new URL("/?error=no_code", request.url));
  }

  // Parse returnTo from state if present
  let returnTo = "/";
  try {
    const parsed = JSON.parse(stateParam);
    if (parsed.returnTo) {
      returnTo = parsed.returnTo;
    }
  } catch {
    // state is a plain UUID, no returnTo
  }

  try {
    const tokenData = await exchangeCodeForToken(code);
    const userInfo = await fetchUserInfo(tokenData.accessToken);

    const secondmeUserId = userInfo.route || userInfo.email || "unknown";

    const user = await prisma.user.upsert({
      where: { secondmeUserId },
      update: {
        name: userInfo.name,
        avatarUrl: userInfo.avatarUrl,
        accessToken: tokenData.accessToken,
        refreshToken: tokenData.refreshToken,
        tokenExpiresAt: new Date(Date.now() + tokenData.expiresIn * 1000),
      },
      create: {
        secondmeUserId,
        name: userInfo.name,
        avatarUrl: userInfo.avatarUrl,
        accessToken: tokenData.accessToken,
        refreshToken: tokenData.refreshToken,
        tokenExpiresAt: new Date(Date.now() + tokenData.expiresIn * 1000),
      },
    });

    const cookieStore = await cookies();
    cookieStore.set("user_id", user.id, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 30,
      path: "/",
    });

    return NextResponse.redirect(new URL(returnTo, request.url));
  } catch (error) {
    console.error("OAuth callback error:", error);
    return NextResponse.redirect(new URL("/?error=auth_failed", request.url));
  }
}
