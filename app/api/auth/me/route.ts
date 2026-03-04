import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest, clearAuthCookie } from "@/lib/auth";
import { ensureDbInitialized, get } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type UserRow = {
  id: number;
  username: string;
};

export async function GET(request: NextRequest) {
  try {
    await ensureDbInitialized();

    const auth = authenticateRequest(request);

    if (!auth) {
      return NextResponse.json({ user: null }, { status: 401 });
    }

    const user = await get<UserRow>("SELECT id, username FROM users WHERE id = ?", [auth.userId]);

    if (!user) {
      const response = NextResponse.json({ error: "Session expired" }, { status: 401 });
      clearAuthCookie(response);
      return response;
    }

    return NextResponse.json({ user });
  } catch {
    return NextResponse.json({ error: "Failed to fetch user" }, { status: 500 });
  }
}
