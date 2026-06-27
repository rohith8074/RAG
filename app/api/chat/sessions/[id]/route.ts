import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/database/prisma";
import { getOrCreateDefaultUser } from "@/lib/database/user";
import { mockDb } from "@/lib/database/mock-db";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getOrCreateDefaultUser();
  const { id } = await params;

  try {
    const chatSession = await prisma.chatSession.findFirst({
      where: { id, userId: user.id },
    });

    if (!chatSession) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    const messages = await prisma.message.findMany({
      where: { sessionId: id },
      include: {
        feedback: {
          select: {
            isPositive: true,
            comment: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json({ session: chatSession, messages });
  } catch (error: any) {
    console.warn(`Database connection failed. Loading messages for session ${id} from in-memory cache.`);
    
    const chatSession = mockDb.sessions.find((s) => s.id === id && s.userId === user.id);
    if (!chatSession) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    const messages = mockDb.messages
      .filter((m) => m.sessionId === id)
      .map((m) => {
        const feedback = mockDb.feedbacks.find((f) => f.messageId === m.id);
        return {
          ...m,
          feedback: feedback 
            ? { isPositive: feedback.isPositive, comment: feedback.comment } 
            : null
        };
      })
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    return NextResponse.json({ session: chatSession, messages });
  }
}
