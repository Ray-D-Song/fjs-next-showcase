import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { ensureDbInitialized, get, run } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TodoRow = {
  id: number;
  title: string;
  completed: number;
  created_at: string;
  updated_at: string;
};

type UpdateTodoBody = {
  title?: unknown;
  completed?: unknown;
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

function parseTodoId(rawId: string): number | null {
  const id = Number(rawId);

  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }

  return id;
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureDbInitialized();

    const auth = authenticateRequest(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id: idText } = await context.params;
    const todoId = parseTodoId(idText);

    if (!todoId) {
      return NextResponse.json({ error: "Invalid todo ID" }, { status: 400 });
    }

    const body = (await request.json()) as UpdateTodoBody;

    const updates: string[] = [];
    const params: Array<string | number | null> = [];

    if (typeof body.title === "string") {
      const title = body.title.trim();

      if (!title) {
        return NextResponse.json({ error: "Todo title cannot be empty" }, { status: 400 });
      }

      if (title.length > 200) {
        return NextResponse.json({ error: "Todo title cannot exceed 200 characters" }, { status: 400 });
      }

      updates.push("title = ?");
      params.push(title);
    }

    if (typeof body.completed === "boolean") {
      updates.push("completed = ?");
      params.push(body.completed ? 1 : 0);
    }

    if (updates.length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
    }

    updates.push("updated_at = CURRENT_TIMESTAMP");

    params.push(todoId, auth.userId);

    const result = await run(
      `UPDATE todos SET ${updates.join(", ")} WHERE id = ? AND user_id = ?`,
      params,
    );

    if (result.changes === 0) {
      return NextResponse.json({ error: "Todo not found" }, { status: 404 });
    }

    const row = await get<TodoRow>(
      "SELECT id, title, completed, created_at, updated_at FROM todos WHERE id = ? AND user_id = ?",
      [todoId, auth.userId],
    );

    if (!row) {
      return NextResponse.json({ error: "Todo not found" }, { status: 404 });
    }

    return NextResponse.json({ todo: mapTodo(row) });
  } catch {
    return NextResponse.json({ error: "Failed to update todo" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureDbInitialized();

    const auth = authenticateRequest(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id: idText } = await context.params;
    const todoId = parseTodoId(idText);

    if (!todoId) {
      return NextResponse.json({ error: "Invalid todo ID" }, { status: 400 });
    }

    const result = await run("DELETE FROM todos WHERE id = ? AND user_id = ?", [todoId, auth.userId]);

    if (result.changes === 0) {
      return NextResponse.json({ error: "Todo not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to delete todo" }, { status: 500 });
  }
}
