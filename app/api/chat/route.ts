import { NextRequest } from "next/server";
import { ChatGroq } from "@langchain/groq";
import { ChatCohere } from "@langchain/cohere";
import { retrieveRelevantChunks } from "@/lib/retrieval/retrieval";
import { RAG_PROMPT } from "@/lib/prompts/prompts";
import { getOpikCallbackHandler, runLlmEvaluation, generateUuidV7 } from "@/lib/evaluation/opik";
import { runRagasEvaluation } from "@/lib/evaluation/ragas";
import { getRedisClient } from "@/lib/database/redis";
import { getOrCreateDefaultUser } from "@/lib/database/user";
import { randomUUID } from "crypto";

export async function POST(req: NextRequest) {
  const user = await getOrCreateDefaultUser();

  try {
    const {
      message,
      sessionId,
      documentIds,
      embeddingProvider,
      temperature,
    } = await req.json();

    if (!message) {
      return new Response(JSON.stringify({ error: "Message is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const redis = await getRedisClient();
    let chatSession: any = null;
    const sessionIdToUse = sessionId || randomUUID();

    // 1. Fetch or create Session in Redis (Pure Redis Stack)
    if (redis) {
      try {
        const sessionStr = await redis.hGet("chat:sessions", sessionIdToUse);
        if (sessionStr) {
          chatSession = JSON.parse(sessionStr);
          // Update timestamp
          chatSession.updatedAt = new Date().toISOString();
          await redis.hSet("chat:sessions", sessionIdToUse, JSON.stringify(chatSession));
        } else {
          chatSession = {
            id: sessionIdToUse,
            title: message.substring(0, 60) || "Conversation Session",
            userId: user.id,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          await redis.hSet("chat:sessions", sessionIdToUse, JSON.stringify(chatSession));
        }
      } catch (redisErr) {
        console.warn("Failed to manage chat session in Redis:", redisErr);
      }
    }

    if (!chatSession) {
      chatSession = {
        id: sessionIdToUse,
        title: message.substring(0, 60) || "Conversation Session",
        userId: user.id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    }

    // 2. Log user message in Redis (Pure Redis Stack)
    let userMsgId: string = generateUuidV7();
    const redisKey = `chat:session:${chatSession.id}`;

    if (redis) {
      try {
        const uMsg = {
          id: userMsgId,
          role: "USER",
          content: message,
          citations: [],
          createdAt: new Date().toISOString(),
        };
        const historyStr = await redis.get(redisKey);
        const history = historyStr ? JSON.parse(historyStr) : [];
        history.push(uMsg);
        await redis.set(redisKey, JSON.stringify(history));
      } catch (redisErr) {
        console.warn("Failed to log user message in Redis:", redisErr);
      }
    }

    // 3. Retrieval Pipeline (Redis Cache check + Qdrant similarity search + Cohere Rerank)
    const startTime = Date.now();
    let sources: any[] = [];
    let contextText = "";

    try {
      const retrieval = await retrieveRelevantChunks(message, {
        topK: 5,
        embeddingProvider,
        documentIds,
      });
      sources = retrieval.sources;
      contextText = retrieval.contextText;
    } catch (retrievalError) {
      console.warn("Vector retrieval failed. Skipping context lookup.", retrievalError);
    }

    // 4. Initialize active model (Groq primary, Cohere fallback)
    const groqApiKey = process.env.Groq_API_key || process.env.GROQ_API_KEY;
    const cohereApiKey = process.env.cohere_api || process.env.COHERE_API_KEY;

    let llm: any = null;
    let selectedModelName = "unknown";

    if (groqApiKey) {
      try {
        console.log("Initializing primary Groq model llama-3.3-70b-versatile...");
        llm = new ChatGroq({
          apiKey: groqApiKey,
          model: "llama-3.3-70b-versatile",
          temperature: temperature !== undefined ? temperature : 0.7,
        });
        selectedModelName = "Groq (llama-3.3-70b-versatile)";
      } catch (err) {
        console.warn("Failed to initialize Groq model. Checking Cohere fallback...", err);
      }
    }

    if (!llm && cohereApiKey) {
      try {
        console.log("Initializing fallback Cohere model command-r-plus...");
        llm = new ChatCohere({
          apiKey: cohereApiKey,
          model: "command-r-plus-08-2024",
          temperature: temperature !== undefined ? temperature : 0.7,
        });
        selectedModelName = "Cohere (command-r-plus-08-2024)";
      } catch (err) {
        console.warn("Failed to initialize Cohere model.", err);
      }
    }

    if (!llm) {
      return new Response(JSON.stringify({ error: "No LLM provider available. Configure GROQ or Cohere API keys." }), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      });
    }

    const opikHandler = getOpikCallbackHandler();
    const callbacks = opikHandler ? [opikHandler] : [];

    // 5. Gather Chat History from Redis memory
    let chatHistory: any[] = [];
    if (redis) {
      try {
        const historyStr = await redis.get(redisKey);
        if (historyStr) {
          const history = JSON.parse(historyStr);
          // Get last 10 messages (excluding the user query we just appended)
          const pastHistory = history.slice(0, -1);
          chatHistory = pastHistory.map((h: any) => [
            h.role === "USER" ? "human" : "ai",
            h.content,
          ]).slice(-10);
        }
      } catch (redisErr) {
        console.warn("Failed to load chat history from Redis.");
      }
    }

    // Format final prompt
    const formattedPrompt = await RAG_PROMPT.formatMessages({
      context: contextText || "No context documents uploaded.",
      chat_history: chatHistory,
      question: message,
    });

    // 6. Readable Stream for NDJSON (Newline Delimited JSON)
    const encoder = new TextEncoder();
    const customStream = new ReadableStream({
      async start(controller) {
        try {
          // Send meta event
          const metaPayload = {
            type: "meta",
            sources,
            sessionId: chatSession!.id,
            userMessageId: userMsgId,
            model: selectedModelName,
          };
          controller.enqueue(encoder.encode(JSON.stringify(metaPayload) + "\n"));

          let assistantText = "";
          
          try {
            // Pin the Opik root trace ID to userMsgId so we can attach feedback scores to it later
            const stream = await llm.stream(formattedPrompt, { 
              callbacks,
              runId: userMsgId,
            });

            for await (const chunk of stream) {
              const content = chunk.content;
              assistantText += content;

              const tokenPayload = {
                type: "token",
                text: content,
              };
              controller.enqueue(encoder.encode(JSON.stringify(tokenPayload) + "\n"));
            }
          } catch (llmError) {
            console.warn("LLM stream failed. Simulating response based on context.");
            const responseText = sources.length > 0 
              ? `Based on "${sources[0].documentName}": ${sources[0].text.substring(0, 150)}...`
              : "I'm sorry, but that information was not found in the uploaded documents.";
            
            for (const char of responseText) {
              assistantText += char;
              controller.enqueue(encoder.encode(JSON.stringify({ type: "token", text: char }) + "\n"));
              await new Promise((r) => setTimeout(r, 10)); // tiny streaming delay
            }
          }

          // Save assistant message in Redis (Pure Redis Stack)
          const assistantMsgId = randomUUID();
          const latency = Date.now() - startTime;

          if (redis) {
            try {
              const aMsg = {
                id: assistantMsgId,
                role: "ASSISTANT",
                content: assistantText,
                citations: sources,
                createdAt: new Date().toISOString(),
              };
              const historyStr = await redis.get(redisKey);
              const history = historyStr ? JSON.parse(historyStr) : [];
              history.push(aMsg);
              await redis.set(redisKey, JSON.stringify(history));

              // Store base latency record in Redis evaluation hash
              const evalRecord = {
                messageId: assistantMsgId,
                query: message,
                latency: latency,
                createdAt: new Date().toISOString(),
              };
              await redis.hSet("evaluation:results", assistantMsgId, JSON.stringify(evalRecord));
              console.log(`Stored assistant reply and latency in Redis memory: ${redisKey}`);
            } catch (redisErr) {
              console.warn("Failed to write assistant response to Redis memory:", redisErr);
            }
          }

          // Send completed payload
          const donePayload = {
            type: "done",
            assistantMessageId: assistantMsgId,
          };
          controller.enqueue(encoder.encode(JSON.stringify(donePayload) + "\n"));

          controller.close();

          // 7. Trigger background LLM-as-a-Judge evaluations for Faithfulness & Relevance (Opik)
          void runLlmEvaluation({
            messageId: assistantMsgId,
            traceId: userMsgId,
            query: message,
            response: assistantText,
            context: contextText,
          });

          // 8. Trigger background RAGas evaluations (Cohere + Redis)
          void runRagasEvaluation({
            messageId: assistantMsgId,
            query: message,
            response: assistantText,
            context: contextText,
          });
        } catch (error) {
          console.error("Streaming compilation failed:", error);
          controller.error(error);
        }
      },
    });

    return new Response(customStream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
      },
    });
  } catch (error: any) {
    console.error("POST chat route error:", error);
    return new Response(
      JSON.stringify({ error: error.message || "Failed to process chat query" }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}

export const runtime = "nodejs";
