import { NextRequest, NextResponse } from "next/server";
import { setAuthCookie, signAuthToken, verifyPassword } from "@/lib/auth";
import { ensureDbInitialized, get } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LoginBody = {
  username?: unknown;
  password?: unknown;
};

type UserRow = {
  id: number;
  username: string;
  password_hash: string;
};

export async function POST(request: NextRequest) {
  try {
    await ensureDbInitialized();

    const body = (await request.json()) as LoginBody;
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!username || !password) {
      return NextResponse.json({ error: "Please enter username and password" }, { status: 400 });
    }

    const user = await get<UserRow>(
      "SELECT id, username, password_hash FROM users WHERE username = ?",
      [username],
    );

    if (!user) {
      return NextResponse.json({ error: "Invalid username or password" }, { status: 401 });
    }

    const ok = await verifyPassword(password, user.password_hash);

    if (!ok) {
      return NextResponse.json({ error: "Invalid username or password" }, { status: 401 });
    }

    const token = signAuthToken({ userId: user.id, username: user.username });

    const response = NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
      },
    });

    setAuthCookie(response, token);
    return response;
  } catch {
    return NextResponse.json({ error: "Login failed, please try again later" }, { status: 500 });
  }
}
