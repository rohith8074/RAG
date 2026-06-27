import { NextRequest, NextResponse } from "next/server";
import { getRedisClient } from "@/lib/database/redis";

/**
 * Returns list of documents stored in Redis.
 * Completely bypasses PostgreSQL/Prisma.
 */
export async function GET(req: NextRequest) {
  try {
    const redis = await getRedisClient();
    let documents: any[] = [];

    if (redis) {
      const allDocs = await redis.hGetAll("doc:list");
      documents = Object.values(allDocs).map((val) => JSON.parse(val as string));
    }

    // Sort by creation date descending
    documents.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return NextResponse.json(documents);
  } catch (error: any) {
    console.error("GET documents API error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to retrieve documents list" },
      { status: 500 }
    );
  }
}
