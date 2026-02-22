import { NextRequest, NextResponse } from "next/server";
import { getAuthUrl } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const returnTo = request.nextUrl.searchParams.get("returnTo") || undefined;
  const authUrl = getAuthUrl(returnTo);
  return NextResponse.redirect(authUrl);
}
