import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { all, ensureDbInitialized, get, run } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TodoRow = {
  id: number;
  title: string;
  completed: number;
  created_at: string;
  updated_at: string;
};

type CreateTodoBody = {
  title?: unknown;
};

function mapTodo(row: TodoRow) {
  return {
    id: row.id,
    title: row.title,
    completed: Boolean(row.completed),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function GET(request: NextRequest) {
  try {
    await ensureDbInitialized();

    const auth = authenticateRequest(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rows = await all<TodoRow>(
      "SELECT id, title, completed, created_at, updated_at FROM todos WHERE user_id = ? ORDER BY id DESC",
      [auth.userId],
    );

    return NextResponse.json({ todos: rows.map(mapTodo) });
  } catch {
    return NextResponse.json({ error: "Failed to fetch todos" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await ensureDbInitialized();

    const auth = authenticateRequest(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as CreateTodoBody;
    const title = typeof body.title === "string" ? body.title.trim() : "";

    if (!title) {
      return NextResponse.json({ error: "Todo title cannot be empty" }, { status: 400 });
    }

    if (title.length > 200) {
      return NextResponse.json({ error: "Todo title cannot exceed 200 characters" }, { status: 400 });
    }

    const result = await run("INSERT INTO todos (user_id, title, completed) VALUES (?, ?, 0)", [
      auth.userId,
      title,
    ]);

    const row = await get<TodoRow>(
      "SELECT id, title, completed, created_at, updated_at FROM todos WHERE id = ?",
      [result.lastID],
    );

    if (!row) {
      return NextResponse.json({ error: "Failed to create todo" }, { status: 500 });
    }

    return NextResponse.json({ todo: mapTodo(row) }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to create todo" }, { status: 500 });
  }
}
