"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type User = {
  id: number;
  username: string;
};

type Todo = {
  id: number;
  title: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
};

type ErrorPayload = {
  error?: string;
};

type AuthResponse = {
  user: User;
};

type TodosResponse = {
  todos: Todo[];
};

type TodoResponse = {
  todo: Todo;
};

async function parseError(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => ({}))) as ErrorPayload;
  return payload.error ?? "Request failed, please try again later";
}

async function getCurrentUser(): Promise<User | null> {
  const response = await fetch("/api/auth/me", {
    method: "GET",
    cache: "no-store",
    credentials: "include",
  });

  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  const payload = (await response.json()) as { user: User };
  return payload.user;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  return (await response.json()) as T;
}

export default function Home() {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [todos, setTodos] = useState<Todo[]>([]);

  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [newTodoTitle, setNewTodoTitle] = useState("");
  const [editingTodoId, setEditingTodoId] = useState<number | null>(null);
  const [editingTodoTitle, setEditingTodoTitle] = useState("");

  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);
  const [isTodoSubmitting, setIsTodoSubmitting] = useState(false);
  const [busyTodoId, setBusyTodoId] = useState<number | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const completedCount = useMemo(
    () => todos.filter((item) => item.completed).length,
    [todos],
  );

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      try {
        const currentUser = await getCurrentUser();
        if (!active) {
          return;
        }

        setUser(currentUser);

        if (currentUser) {
          const payload = await requestJson<TodosResponse>("/api/todos");
          if (!active) {
            return;
          }

          setTodos(payload.todos);
        }
      } catch (bootstrapError) {
        if (!active) {
          return;
        }

        setError(bootstrapError instanceof Error ? bootstrapError.message : "Initialization failed");
      } finally {
        if (active) {
          setReady(true);
        }
      }
    }

    void bootstrap();

    return () => {
      active = false;
    };
  }, []);

  async function reloadTodos() {
    const payload = await requestJson<TodosResponse>("/api/todos");
    setTodos(payload.todos);
  }

  async function handleAuthSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedUsername = username.trim();

    if (!trimmedUsername || !password) {
      setError("Please enter username and password");
      return;
    }

    setIsAuthSubmitting(true);

    try {
      const endpoint = authMode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload = await requestJson<AuthResponse>(endpoint, {
        method: "POST",
        body: JSON.stringify({ username: trimmedUsername, password }),
      });

      setUser(payload.user);
      setPassword("");
      await reloadTodos();
      setNotice(authMode === "login" ? "Logged in successfully" : "Registered successfully and logged in");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Authentication failed");
    } finally {
      setIsAuthSubmitting(false);
    }
  }

  async function handleLogout() {
    setError(null);
    setNotice(null);

    try {
      await requestJson<{ success: boolean }>("/api/auth/logout", { method: "POST" });
      setUser(null);
      setTodos([]);
      setUsername("");
      setPassword("");
      setNotice("Logged out");
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : "Logout failed");
    }
  }

  async function handleCreateTodo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const title = newTodoTitle.trim();
    if (!title) {
      setError("Todo title cannot be empty");
      return;
    }

    setIsTodoSubmitting(true);

    try {
      const payload = await requestJson<TodoResponse>("/api/todos", {
        method: "POST",
        body: JSON.stringify({ title }),
      });

      setTodos((previous) => [payload.todo, ...previous]);
      setNewTodoTitle("");
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Failed to create todo");
    } finally {
      setIsTodoSubmitting(false);
    }
  }

  async function handleToggleTodo(todo: Todo) {
    setError(null);
    setNotice(null);
    setBusyTodoId(todo.id);

    try {
      const payload = await requestJson<TodoResponse>(`/api/todos/${todo.id}`, {
        method: "PATCH",
        body: JSON.stringify({ completed: !todo.completed }),
      });

      setTodos((previous) =>
        previous.map((item) => (item.id === payload.todo.id ? payload.todo : item)),
      );
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : "Failed to update status");
    } finally {
      setBusyTodoId(null);
    }
  }

  function startEditing(todo: Todo) {
    setEditingTodoId(todo.id);
    setEditingTodoTitle(todo.title);
    setError(null);
    setNotice(null);
  }

  function cancelEditing() {
    setEditingTodoId(null);
    setEditingTodoTitle("");
  }

  async function saveEditing(todoId: number) {
    const title = editingTodoTitle.trim();

    if (!title) {
      setError("Todo title cannot be empty");
      return;
    }

    setError(null);
    setNotice(null);
    setBusyTodoId(todoId);

    try {
      const payload = await requestJson<TodoResponse>(`/api/todos/${todoId}`, {
        method: "PATCH",
        body: JSON.stringify({ title }),
      });

      setTodos((previous) =>
        previous.map((item) => (item.id === payload.todo.id ? payload.todo : item)),
      );
      cancelEditing();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Failed to update todo");
    } finally {
      setBusyTodoId(null);
    }
  }

  async function handleDeleteTodo(todoId: number) {
    setError(null);
    setNotice(null);
    setBusyTodoId(todoId);

    try {
      await requestJson<{ success: boolean }>(`/api/todos/${todoId}`, {
        method: "DELETE",
      });

      setTodos((previous) => previous.filter((item) => item.id !== todoId));
      if (editingTodoId === todoId) {
        cancelEditing();
      }
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Failed to delete todo");
    } finally {
      setBusyTodoId(null);
    }
  }

  if (!ready) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-3xl items-center justify-center px-6 py-16">
        <p className="rounded-xl bg-white/80 px-5 py-3 text-sm text-slate-600 shadow-sm">
          Loading app...
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col gap-8 px-6 py-10">
      <header className="rounded-2xl bg-white/85 p-6 shadow-lg shadow-slate-200/50 backdrop-blur">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">Next Todo</h1>
            <p className="mt-2 text-sm text-slate-600">
              SQLite persistence + JWT authentication
            </p>
          </div>

          {user ? (
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700">
                {user.username}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
              >
                Logout
              </button>
            </div>
          ) : (
            <div className="text-sm text-slate-500">Please log in to manage your todos</div>
          )}
        </div>
      </header>

      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      ) : null}

      {notice ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {notice}
        </p>
      ) : null}

      {!user ? (
        <section className="rounded-2xl bg-white/85 p-6 shadow-lg shadow-slate-200/50 backdrop-blur">
          <div className="mb-5 flex gap-2">
            <button
              type="button"
              onClick={() => setAuthMode("login")}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                authMode === "login"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => setAuthMode("register")}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                authMode === "register"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              Register
            </button>
          </div>

          <form className="grid gap-4" onSubmit={handleAuthSubmit}>
            <label className="grid gap-2 text-sm text-slate-700">
              Username
              <input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 outline-none transition focus:border-slate-400"
                placeholder="3-20 letters, numbers, or underscores"
              />
            </label>

            <label className="grid gap-2 text-sm text-slate-700">
              Password
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 outline-none transition focus:border-slate-400"
                placeholder="At least 6 characters"
              />
            </label>

            <button
              type="submit"
              disabled={isAuthSubmitting}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isAuthSubmitting ? "Submitting..." : authMode === "login" ? "Login" : "Register"}
            </button>
          </form>
        </section>
      ) : (
        <>
          <section className="rounded-2xl bg-white/85 p-6 shadow-lg shadow-slate-200/50 backdrop-blur">
            <form className="flex flex-col gap-3 sm:flex-row" onSubmit={handleCreateTodo}>
              <input
                value={newTodoTitle}
                onChange={(event) => setNewTodoTitle(event.target.value)}
                placeholder="Enter a new todo"
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 outline-none transition focus:border-slate-400"
              />
              <button
                type="submit"
                disabled={isTodoSubmitting}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isTodoSubmitting ? "Adding..." : "Add Todo"}
              </button>
            </form>

            <div className="mt-4 text-sm text-slate-600">
              Total {todos.length}, completed {completedCount}
            </div>
          </section>

          <section className="rounded-2xl bg-white/85 p-6 shadow-lg shadow-slate-200/50 backdrop-blur">
            {todos.length === 0 ? (
              <p className="text-sm text-slate-500">No todos yet. Add your first one.</p>
            ) : (
              <ul className="grid gap-3">
                {todos.map((todo) => {
                  const isBusy = busyTodoId === todo.id;
                  const isEditing = editingTodoId === todo.id;

                  return (
                    <li
                      key={todo.id}
                      className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-[auto_1fr_auto] sm:items-center"
                    >
                      <input
                        type="checkbox"
                        checked={todo.completed}
                        disabled={isBusy}
                        onChange={() => {
                          void handleToggleTodo(todo);
                        }}
                        className="h-5 w-5 rounded border-slate-300 text-slate-900 focus:ring-slate-400"
                      />

                      {isEditing ? (
                        <input
                          value={editingTodoTitle}
                          onChange={(event) => setEditingTodoTitle(event.target.value)}
                          className="rounded-lg border border-slate-300 px-3 py-2 outline-none transition focus:border-slate-400"
                        />
                      ) : (
                        <div className="min-w-0">
                          <p
                            className={`truncate text-sm ${
                              todo.completed ? "text-slate-400 line-through" : "text-slate-800"
                            }`}
                          >
                            {todo.title}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">Updated at {todo.updatedAt}</p>
                        </div>
                      )}

                      <div className="flex gap-2">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                void saveEditing(todo.id);
                              }}
                              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={cancelEditing}
                              className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => startEditing(todo)}
                              className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                void handleDeleteTodo(todo.id);
                              }}
                              className="rounded-lg bg-red-500 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}
