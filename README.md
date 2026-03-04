# Next Full-stack Todo (SQLite + JWT)

A production-ready Next.js full-stack Todo sample for Node.js deployment, using:

- `sqlite3`: local persistent storage
- `jsonwebtoken`: authentication (JWT + HttpOnly cookie)
- Next.js App Router API Routes: backend endpoints

## Features

- User register / login / logout
- JWT authentication (7-day expiration)
- Todo CRUD (users can only access their own data)
- Automatic SQLite schema initialization

## Local Development

1. Install dependencies

```bash
pnpm install
pnpm approve-builds
```

In the interactive prompt, select and confirm `sqlite3` so its native build script can run.

2. Configure environment variables

```bash
cp .env.example .env.local
```

At minimum, set:

- `JWT_SECRET`: JWT signing secret
- `SQLITE_DB_PATH`: SQLite file path (optional, defaults to `./data/todo.db`)

3. Start the dev server

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000)

## Production Deployment (Node.js)

This project is already configured with:

- `output: "standalone"` in `next.config.ts`
- `serverExternalPackages: ["sqlite3"]`

Recommended deployment flow:

```bash
pnpm install --frozen-lockfile
pnpm approve-builds
pnpm build
NODE_ENV=production JWT_SECRET="your-strong-secret" SQLITE_DB_PATH="/absolute/path/todo.db" node .next/standalone/server.js
```

Use a persistent directory (for example, mounted storage) for `SQLITE_DB_PATH` to avoid data loss on restart.

## API Overview

- `POST /api/auth/register`: Register
- `POST /api/auth/login`: Login
- `POST /api/auth/logout`: Logout
- `GET /api/auth/me`: Current user
- `GET /api/todos`: List todos
- `POST /api/todos`: Create a todo
- `PATCH /api/todos/:id`: Update a todo (`title` / `completed`)
- `DELETE /api/todos/:id`: Delete a todo
