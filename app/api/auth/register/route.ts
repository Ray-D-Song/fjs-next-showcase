import { NextRequest, NextResponse } from "next/server";
import { ensureJwtSecretConfigured, hashPassword, setAuthCookie, signAuthToken } from "@/lib/auth";
import { ensureDbInitialized, get, run } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RegisterBody = {
  username?: unknown;
  password?: unknown;
};

function validateUsername(value: string): boolean {
  return /^[a-zA-Z0-9_]{3,20}$/.test(value);
}

export async function POST(request: NextRequest) {
  let transactionStarted = false;

  try {
    const body = (await request.json()) as RegisterBody;
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!validateUsername(username)) {
      return NextResponse.json(
        { error: "Username must be 3-20 chars (letters, numbers, or underscores)" },
        { status: 400 },
      );
    }

    if (password.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 });
    }

    // In production, fail fast before any DB work if JWT secret is missing.
    ensureJwtSecretConfigured();

    await ensureDbInitialized();

    const existingUser = await get<{ id: number }>("SELECT id FROM users WHERE username = ?", [
      username,
    ]);

    if (existingUser) {
      return NextResponse.json({ error: "Username already exists" }, { status: 409 });
    }

    await run("BEGIN TRANSACTION");
    transactionStarted = true;

    const passwordHash = await hashPassword(password);
    const insertResult = await run(
      "INSERT INTO users (username, password_hash) VALUES (?, ?)",
      [username, passwordHash],
    );

    const user = { id: insertResult.lastID, username };
    const token = signAuthToken({ userId: user.id, username: user.username });
    await run("COMMIT");
    transactionStarted = false;

    const response = NextResponse.json({ user }, { status: 201 });
    setAuthCookie(response, token);

    return response;
  } catch (error) {
    if (transactionStarted) {
      try {
        await run("ROLLBACK");
      } catch (rollbackError) {
        console.error("Rollback failed after registration error:", rollbackError);
      }
    }

    if (error instanceof Error && error.message === "JWT_SECRET is required in production") {
      return NextResponse.json(
        { error: "Server is not configured: JWT_SECRET is missing" },
        { status: 500 },
      );
    }

    console.error("Registration failed:", error);
    if (error instanceof Error && error.message.includes("SQLITE_CONSTRAINT")) {
      return NextResponse.json({ error: "Username already exists" }, { status: 409 });
    }

    return NextResponse.json({ error: "Registration failed, please try again later" }, { status: 500 });
  }
}
