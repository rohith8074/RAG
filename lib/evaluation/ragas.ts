import { getRedisClient } from "../database/redis";

const RAGAS_JUDGE_SYSTEM_PROMPT = `You are a strict LLM evaluator implementing RAGas (Retrieval Augmented Generation Assessment) metrics.
Evaluate the RAG pipeline results based on the provided query, response, and context.

Compute the following 4 metrics as floats between 0.0 (poor) and 1.0 (excellent):
1. "faithfulness": is the response fully grounded in the context without external information or hallucinations?
2. "answerRelevance": does the response directly address and answer the query?
3. "contextPrecision": how relevant and focused are the retrieved context blocks (excluding noise)?
4. "contextRecall": did the retrieved context capture all the necessary information to answer the query?

Respond in JSON format with these exact keys:
{
  "faithfulness": number,
  "answerRelevance": number,
  "contextPrecision": number,
  "contextRecall": number,
  "reason": string
}

Respond ONLY with the raw JSON, no code fences, markdown, or text outside the JSON.`;

interface RagasParams {
  messageId: string;
  query: string;
  response: string;
  context: string;
}

/**
 * Runs a background evaluation using Cohere to compute RAGas-style metrics,
 * and saves the scores in Redis under the key 'ragas:eval:{messageId}'.
 */
export async function runRagasEvaluation(params: RagasParams) {
  const { messageId, query, response, context } = params;
  const cohereApiKey = process.env.cohere_api || process.env.COHERE_API_KEY;

  if (!cohereApiKey) {
    console.warn("COHERE_API_KEY is not configured. RAGas evaluations will be bypassed.");
    return;
  }

  console.log(`Starting background RAGas evaluation for message ID: ${messageId}`);

  try {
    const res = await fetch("https://api.cohere.com/v2/chat", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${cohereApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "command-r-plus-08-2024",
        messages: [
          { role: "system", content: RAGAS_JUDGE_SYSTEM_PROMPT },
          { role: "user", content: `Query: ${query}\nResponse: ${response}\nContext:\n${context}` }
        ],
        temperature: 0.1,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const text = data.message?.content?.[0]?.text || "";
      
      // Sanitize JSON response text
      const cleanJsonText = text
        .replace(/```json/g, "")
        .replace(/```/g, "")
        .trim();

      const metrics = JSON.parse(cleanJsonText);

      // Save evaluation metrics in Redis
      const redis = await getRedisClient();
      if (redis) {
        const redisKey = `ragas:eval:${messageId}`;
        await redis.set(redisKey, JSON.stringify(metrics));
        console.log(`Successfully stored RAGas evaluation metrics in Redis for key: ${redisKey}`);
      }
    } else {
      console.warn(`Cohere RAGas evaluation API returned status ${res.status}:`, await res.text());
    }
  } catch (error) {
    console.error(`Failed to execute RAGas evaluation for message ${messageId}:`, error);
  }
}
