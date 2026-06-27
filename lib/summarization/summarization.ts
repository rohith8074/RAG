import { EXECUTIVE_SUMMARY_PROMPT, DETAILED_SUMMARY_PROMPT, KEYWORDS_PROMPT, QUESTIONS_PROMPT } from "../prompts/prompts";

export interface GeneratedSummary {
  execSummary: string;
  detailedSummary: string;
  keywords: string[];
  suggestedQuestions: string[];
}

async function callLlmForSummary(prompt: string, textSample: string): Promise<string> {
  const groqApiKey = process.env.Groq_API_key || process.env.GROQ_API_KEY;
  const cohereApiKey = process.env.cohere_api || process.env.COHERE_API_KEY;
  const fullPrompt = prompt.replace("{text}", textSample);

  if (groqApiKey) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${groqApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [{ role: "user", content: fullPrompt }],
          temperature: 0.2,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        return data.choices[0].message.content.trim();
      }
    } catch (e) {
      console.warn("Groq summarization request failed. Trying Cohere...", e);
    }
  }

  if (cohereApiKey) {
    try {
      const res = await fetch("https://api.cohere.com/v2/chat", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${cohereApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "command-r-plus-08-2024",
          messages: [{ role: "user", content: fullPrompt }],
          temperature: 0.2,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        return data.message.content[0].text.trim();
      }
    } catch (e) {
      console.warn("Cohere summarization request failed.", e);
    }
  }

  throw new Error("No active LLM keys found for summary generation.");
}

/**
 * Generates summaries and metadata for a given document text using Groq or Cohere.
 */
export async function generateDocumentSummary(documentText: string): Promise<GeneratedSummary> {
  // If the text is extremely long, truncate it to stay within reasonable context window
  const maxLength = 20000;
  const textSample = documentText.length > maxLength 
    ? documentText.substring(0, maxLength) + "\n\n[Content truncated for summary generation...]"
    : documentText;

  try {
    console.log(`Generating summaries using LLM Cloud APIs...`);

    const execSummary = await callLlmForSummary(EXECUTIVE_SUMMARY_PROMPT, textSample);
    const detailedSummary = await callLlmForSummary(DETAILED_SUMMARY_PROMPT, textSample);
    
    const keywordsRaw = await callLlmForSummary(KEYWORDS_PROMPT, textSample);
    const keywords = keywordsRaw
      .split(",")
      .map((k) => k.trim())
      .filter((k) => k.length > 0);

    const questionsRaw = await callLlmForSummary(QUESTIONS_PROMPT, textSample);
    const suggestedQuestions = questionsRaw
      .split("\n")
      .map((q) => q.replace(/^\d+\.\s*/, "").trim())
      .filter((q) => q.length > 0 && q.endsWith("?"));

    return {
      execSummary,
      detailedSummary,
      keywords,
      suggestedQuestions,
    };
  } catch (error) {
    console.error("LLM summary generation failed:", error);
    return {
      execSummary: "Executive summary generation failed.",
      detailedSummary: "Detailed summary generation failed.",
      keywords: ["error", "document"],
      suggestedQuestions: ["Why did the summary generation fail?"],
    };
  }
}
