import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import jwt from "jsonwebtoken";
import type { NextRequest, NextResponse } from "next/server";

const scryptAsync = promisify(scrypt);

export const AUTH_COOKIE_NAME = "todo_token";

export type AuthPayload = {
  userId: number;
  username: string;
};

function getJwtSecret(): string {
  const value = process.env.JWT_SECRET;

  if (value) {
    return value;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET is required in production");
  }

  return "dev-only-secret-change-me";
}

export function ensureJwtSecretConfigured(): void {
  void getJwtSecret();
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${derivedKey.toString("hex")}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [salt, keyHex] = storedHash.split(":");

  if (!salt || !keyHex) {
    return false;
  }

  const derivedKey = (await scryptAsync(password, salt, 64)) as Buffer;
  const originalKey = Buffer.from(keyHex, "hex");

  if (originalKey.length !== derivedKey.length) {
    return false;
  }

  return timingSafeEqual(originalKey, derivedKey);
}

export function signAuthToken(payload: AuthPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: "7d" });
}

export function verifyAuthToken(token: string): AuthPayload | null {
  try {
    const payload = jwt.verify(token, getJwtSecret());

    if (
      typeof payload === "object" &&
      payload !== null &&
      typeof payload.userId === "number" &&
      typeof payload.username === "string"
    ) {
      return { userId: payload.userId, username: payload.username };
    }

    return null;
  } catch {
    return null;
  }
}

export function readTokenFromRequest(request: NextRequest): string | null {
  const authorization = request.headers.get("authorization");

  if (authorization?.startsWith("Bearer ")) {
    const bearerToken = authorization.slice("Bearer ".length).trim();
    if (bearerToken) {
      return bearerToken;
    }
  }

  return request.cookies.get(AUTH_COOKIE_NAME)?.value ?? null;
}

export function authenticateRequest(request: NextRequest): AuthPayload | null {
  const token = readTokenFromRequest(request);

  if (!token) {
    return null;
  }

  return verifyAuthToken(token);
}

export function setAuthCookie(response: NextResponse, token: string): void {
  response.cookies.set({
    name: AUTH_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7,
    path: "/",
  });
}

export function clearAuthCookie(response: NextResponse): void {
  response.cookies.set({
    name: AUTH_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
    path: "/",
  });
}
