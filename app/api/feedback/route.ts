import { NextRequest, NextResponse } from "next/server";
import { getRedisClient } from "@/lib/database/redis";

/**
 * Stores or updates user feedback for a specific chat message.
 * Completely bypasses PostgreSQL/Prisma.
 */
export async function POST(req: NextRequest) {
  try {
    const { messageId, isPositive, comment } = await req.json();

    if (!messageId) {
      return NextResponse.json({ error: "Message ID is required" }, { status: 400 });
    }

    const redis = await getRedisClient();
    if (!redis) {
      return NextResponse.json({ error: "Redis not connected" }, { status: 500 });
    }

    const feedback = {
      messageId,
      isPositive,
      comment: comment || "",
      createdAt: new Date().toISOString(),
    };

    // Save/update in Redis hash
    await redis.hSet("feedback:scores", messageId, JSON.stringify(feedback));
    console.log(`Stored user feedback in Redis for message ID: ${messageId}`);

    return NextResponse.json({ success: true, feedback });
  } catch (error: any) {
    console.error("POST feedback API error:", error);
    return NextResponse.json({ error: "Failed to record feedback" }, { status: 500 });
  }
}
