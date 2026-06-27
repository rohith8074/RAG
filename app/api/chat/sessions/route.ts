import { NextRequest, NextResponse } from "next/server";
import { getOrCreateDefaultUser } from "@/lib/database/user";
import { getRedisClient } from "@/lib/database/redis";

/**
 * Returns list of chat sessions stored in Redis.
 * Completely bypasses PostgreSQL/Prisma.
 */
export async function GET(req: NextRequest) {
  const user = await getOrCreateDefaultUser();
  const redis = await getRedisClient();

  if (!redis) {
    return NextResponse.json([]);
  }

  try {
    const allSessions = await redis.hGetAll("chat:sessions");
    const sessions = Object.values(allSessions)
      .map((val) => JSON.parse(val as string))
      .filter((s: any) => s.userId === user.id);

    // Sort by updatedAt descending
    sessions.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    return NextResponse.json(sessions);
  } catch (error: any) {
    console.error("GET chat sessions API error:", error);
    return NextResponse.json([], { status: 500 });
  }
}
