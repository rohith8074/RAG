import { ChatPromptTemplate, MessagesPlaceholder } from "@langchain/core/prompts";

/**
 * Prompt template for condensing chat history + a new user question
 * into a standalone query.
 */
export const CONDENSE_QUESTION_PROMPT = ChatPromptTemplate.fromMessages([
  [
    "system",
    "Given the following conversation history and a follow-up question, rephrase the follow-up question to be a standalone question that can be searched for in a document database. Do NOT answer the question. If the follow-up question is already standalone, simply repeat it."
  ],
  new MessagesPlaceholder("chat_history"),
  ["human", "{question}"],
]);

/**
 * Main RAG Prompt template for answering questions based on context.
 */
export const RAG_PROMPT = ChatPromptTemplate.fromMessages([
  [
    "system",
    `You are an expert AI Assistant designed to answer user questions using only the provided context.

Context rules:
- Retrieve the answer ONLY from the provided document chunks below.
- If the answer is not available in the context, respond EXACTLY with: "I'm sorry, but that information was not found in the uploaded documents."
- Do NOT make up, assume, or extrapolate facts.
- Include citations in your response where appropriate.

Provided Document Context:
======================
{context}
======================`
  ],
  new MessagesPlaceholder("chat_history"),
  ["human", "{question}"],
]);

/**
 * Prompts for document summarization
 */
export const EXECUTIVE_SUMMARY_PROMPT = `Analyze the following document text and write a concise Executive Summary (1-2 paragraphs max) highlighting the core purpose, target audience, and primary findings:

{text}`;

export const DETAILED_SUMMARY_PROMPT = `Analyze the following document text and provide a detailed structured summary. Include key sections, detailed findings, and any conclusions:

{text}`;

export const KEYWORDS_PROMPT = `Analyze the following document text and extract the top 10 most relevant keywords or short phrases. Return them as a comma-separated list:

{text}`;

export const QUESTIONS_PROMPT = `Analyze the following document text and generate 4-5 relevant suggested questions that a user might want to ask about this document:

{text}`;
