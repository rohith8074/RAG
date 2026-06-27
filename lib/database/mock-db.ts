// Simple in-memory fallback database store to allow testing the RAG app
// without having a live PostgreSQL server configured.

export interface MockDocument {
  id: string;
  name: string;
  size: number;
  status: string;
  chunkCount: number | null;
  createdAt: Date;
  userId: string;
}

export interface MockSummary {
  id: string;
  documentId: string;
  execSummary: string;
  detailedSummary: string;
  keywords: string[];
  suggestedQuestions: string[];
  createdAt: Date;
}

export interface MockChatSession {
  id: string;
  title: string;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface MockMessage {
  id: string;
  sessionId: string;
  role: string;
  content: string;
  citations: any;
  createdAt: Date;
  feedback?: {
    isPositive: boolean;
    comment: string | null;
  } | null;
}

export interface MockFeedback {
  id: string;
  messageId: string;
  isPositive: boolean;
  comment: string | null;
  createdAt: Date;
}

export interface MockEvaluation {
  id: string;
  messageId: string;
  faithfulness: number | null;
  relevance: number | null;
  precision: number | null;
  recall: number | null;
  latency: number | null;
  createdAt: Date;
}

// Global in-memory storage arrays
class MemoryDb {
  documents: MockDocument[] = [];
  summaries: MockSummary[] = [];
  sessions: MockChatSession[] = [];
  messages: MockMessage[] = [];
  feedbacks: MockFeedback[] = [];
  evaluations: MockEvaluation[] = [];

  constructor() {
    // Add some sample mockup documents to populate dashboard initially
    const sampleId1 = "d1111111-1111-1111-1111-111111111111";
    this.documents.push({
      id: sampleId1,
      name: "Financial_Report_Q3_2026.pdf",
      size: 2450122,
      status: "INDEXED",
      chunkCount: 42,
      createdAt: new Date(Date.now() - 3600000 * 24),
      userId: "00000000-0000-0000-0000-000000000000",
    });

    this.summaries.push({
      id: "s1111111-1111-1111-1111-111111111111",
      documentId: sampleId1,
      execSummary: "This document is a comprehensive Q3 2026 Financial Performance Report. It covers revenue growth, margin structures, operational expenses, and corporate outlook.",
      detailedSummary: "1. Revenue reached $12.4M, representing a 14% year-over-year growth.\n2. Gross margins stabilized at 68% due to SaaS product expansion.\n3. Operational expenses spiked by 8% due to increased AI GPU cluster rentals.\n4. Free cash flow remains positive at $2.1M.",
      keywords: ["Revenue", "Financials", "Margins", "Q3 2026", "Operational Expenses"],
      suggestedQuestions: [
        "What was the total revenue for Q3 2026?",
        "What is the gross margin percentage?",
        "Why did operational expenses increase?",
      ],
      createdAt: new Date(),
    });
  }
}

// Persist the in-memory database across hot reloads in Next.js development
declare global {
  var globalMemoryDb: undefined | MemoryDb;
}

const db = globalThis.globalMemoryDb ?? new MemoryDb();

if (process.env.NODE_ENV !== "production") {
  globalThis.globalMemoryDb = db;
}

export const mockDb = db;
