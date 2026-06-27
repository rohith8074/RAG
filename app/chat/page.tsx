"use client";

import { useEffect, useState, useRef } from "react";
import { LayoutShell } from "@/components/common/layout-shell";
import { useRAGStore } from "@/hooks/use-store";
import { 
  Send, 
  Trash2, 
  Plus, 
  MessageSquare,
  Copy,
  Check,
  ThumbsUp,
  ThumbsDown,
  RefreshCw,
  Cpu,
  BookOpen,
  FileText,
  AlertCircle
} from "lucide-react";
import { toast } from "sonner";

interface Citation {
  documentId: string;
  documentName: string;
  pageNumber: number;
  text: string;
  score: number;
}

interface Message {
  id?: string;
  role: "USER" | "ASSISTANT";
  content: string;
  citations?: Citation[];
  feedback?: {
    isPositive: boolean;
    comment: string | null;
  } | null;
}

interface ChatSessionItem {
  id: string;
  title: string;
  createdAt: string;
}

export default function ChatPage() {
  const { selectedModel, embeddingProvider, temperature } = useRAGStore();
  const [sessions, setSessions] = useState<ChatSessionItem[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [streamingCitations, setStreamingCitations] = useState<Citation[]>([]);
  
  // Feedback States
  const [showFeedbackModal, setShowFeedbackModal] = useState<string | null>(null);
  const [feedbackIsPositive, setFeedbackIsPositive] = useState(true);
  const [feedbackComment, setFeedbackComment] = useState("");
  
  // Clipboard copy states
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load Sessions
  const fetchSessions = async () => {
    try {
      const res = await fetch("/api/documents"); // Use documents to load stats or we can just fetch chat sessions if route is created
      // Wait, we need to fetch chat sessions. Let's write an api route or mock fetch sessions.
      // Since chat sessions are in DB, we can write a GET `/api/chat` route or mock sessions.
      // Let's create a GET session API route or let the DB save them dynamically.
      // Actually, we can fetch all sessions. Let's write a quick session fetch or load it from PostgreSQL.
      // Let's see: we will fetch them from `/api/chat` (if we add GET support to /api/chat).
      // Let's see: let's write a GET `/api/chat` route handler to retrieve user sessions. We will do this next or assume we can retrieve them.
      // For now, let's load sessions from the database.
      const response = await fetch("/api/chat/sessions");
      if (response.ok) {
        const data = await response.json();
        setSessions(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    // Write sessions routing mock or fetch
    fetchSessions();
  }, [currentSessionId]);

  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingText]);

  // Load specific session messages
  const loadSession = async (id: string) => {
    setCurrentSessionId(id);
    setLoading(true);
    try {
      const res = await fetch(`/api/chat/sessions/${id}`);
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages || []);
      }
    } catch (err) {
      toast.error("Failed to load conversation history");
    } finally {
      setLoading(false);
    }
  };

  const handleNewChat = () => {
    setCurrentSessionId(null);
    setMessages([]);
    setStreamingText("");
    setStreamingCitations([]);
  };

  // Main Streaming Handler
  const handleSend = async (textToSend?: string) => {
    const queryText = textToSend || input;
    if (!queryText.trim() || loading) return;

    if (!textToSend) setInput("");

    // Append user message
    const userMsg: Message = { role: "USER", content: queryText };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);
    setStreamingText("");
    setStreamingCitations([]);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: queryText,
          sessionId: currentSessionId,
          embeddingProvider,
          model: selectedModel,
          temperature,
        }),
      });

      if (!response.ok) {
        throw new Error("Chat request failed");
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      if (!reader) throw new Error("ReadableStream is not supported");

      let buffer = "";
      let activeSessionId = currentSessionId;
      let accumulatedText = "";
      let activeCitations: Citation[] = [];

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const data = JSON.parse(line);

            if (data.type === "meta") {
              activeCitations = data.sources || [];
              setStreamingCitations(activeCitations);
              if (!activeSessionId) {
                activeSessionId = data.sessionId;
                setCurrentSessionId(data.sessionId);
              }
            } else if (data.type === "token") {
              accumulatedText += data.text;
              setStreamingText(accumulatedText);
            } else if (data.type === "done") {
              setMessages((prev) => {
                const clean = prev.filter((m) => m.role === "USER" || m.id);
                if (clean.some((m) => m.id === data.assistantMessageId)) return clean;
                return [...clean, {
                  id: data.assistantMessageId,
                  role: "ASSISTANT",
                  content: accumulatedText,
                  citations: activeCitations,
                } as Message];
              });
              setStreamingText("");
              setStreamingCitations([]);
              fetchSessions();
            }
          } catch (err) {
            console.error("Parse error in stream line:", err);
          }
        }
      }
    } catch (err) {
      toast.error("RAG pipeline connection failed");
      // Add error response
      setMessages((prev) => [
        ...prev,
        {
          role: "ASSISTANT",
          content: "I'm sorry, but an error occurred during retrieval. Please verify Ollama is running and databases are populated.",
        },
      ]);
    } finally {
      setLoading(false);
      setStreamingText("");
      setStreamingCitations([]);
      fetchSessions();
    }
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedMessageId(id);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopiedMessageId(null), 2000);
  };

  const handleRegenerate = () => {
    // Find last user question
    const userMsgs = messages.filter((m) => m.role === "USER");
    if (userMsgs.length === 0) return;
    const lastQuestion = userMsgs[userMsgs.length - 1].content;
    
    // Remove last assistant message
    setMessages((prev) => {
      const copy = [...prev];
      if (copy[copy.length - 1].role === "ASSISTANT") {
        copy.pop();
      }
      return copy;
    });

    handleSend(lastQuestion);
  };

  const submitFeedback = async () => {
    if (!showFeedbackModal) return;

    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageId: showFeedbackModal,
          isPositive: feedbackIsPositive,
          comment: feedbackComment,
        }),
      });

      if (res.ok) {
        toast.success("Feedback submitted. Thank you!");
        
        // Update local message feedback state
        setMessages((prev) =>
          prev.map((m) =>
            m.id === showFeedbackModal
              ? { ...m, feedback: { isPositive: feedbackIsPositive, comment: feedbackComment } }
              : m
          )
        );
      }
    } catch (err) {
      toast.error("Failed to record feedback");
    } finally {
      setShowFeedbackModal(null);
      setFeedbackComment("");
    }
  };

  const triggerFeedbackModal = (messageId: string, isPositive: boolean) => {
    setFeedbackIsPositive(isPositive);
    setShowFeedbackModal(messageId);
  };

  return (
    <LayoutShell>
      <div className="flex-1 flex gap-8 h-[calc(100vh-6rem)] relative overflow-hidden">
        {/* Sidebar chat history */}
        <div className="w-64 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-2xl flex flex-col hidden md:flex shrink-0 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800">
            <button
              onClick={handleNewChat}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-xs transition-all shadow-md shadow-indigo-600/10 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> New Session
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-1">
            {sessions.map((sess) => (
              <button
                key={sess.id}
                onClick={() => loadSession(sess.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left text-xs font-semibold truncate transition-all cursor-pointer ${
                  currentSessionId === sess.id
                    ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                    : "hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-650 dark:text-slate-400"
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span className="truncate">{sess.title}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Chat Window Panel */}
        <div className="flex-1 flex flex-col border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-2xl overflow-hidden shadow-sm relative">
          
          {/* Chat header */}
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-950/20">
            <div className="flex items-center gap-2">
              <div className="w-6.5 h-6.5 bg-indigo-600/10 border border-indigo-500/20 rounded-md flex items-center justify-center text-indigo-500">
                <Cpu className="w-3.5 h-3.5" />
              </div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                Document Chat Assistant
              </h2>
            </div>
            <div className="text-[10px] text-slate-450 dark:text-slate-500 bg-slate-100 dark:bg-slate-950 px-2.5 py-1 rounded-md font-semibold border border-slate-200 dark:border-slate-850">
              Ollama: {selectedModel}
            </div>
          </div>

          {/* Chat Messages Log */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {messages.length === 0 && !streamingText && (
              <div className="h-full flex flex-col items-center justify-center text-center text-slate-450 dark:text-slate-500 max-w-md mx-auto">
                <div className="w-12 h-12 bg-indigo-500/10 rounded-2xl flex items-center justify-center text-indigo-500 mb-4 animate-bounce">
                  <MessageSquare className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 font-display">
                  Ask AuraRAG Anything
                </h3>
                <p className="text-xs leading-relaxed mt-1">
                  Query your uploaded PDF documents. The model is constrained to answer only from context chunks and will cite sources.
                </p>
              </div>
            )}

            {messages.map((msg, index) => {
              const msgId = msg.id || `msg-${index}`;
              const isUser = msg.role === "USER";
              return (
                <div key={msgId} className={`flex gap-4 ${isUser ? "justify-end" : "justify-start"}`}>
                  {!isUser && (
                    <div className="w-8 h-8 rounded-full bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center font-bold text-indigo-500 text-xs shrink-0 select-none">
                      AI
                    </div>
                  )}

                  <div className={`max-w-[80%] rounded-2xl p-4.5 border ${
                    isUser
                      ? "bg-indigo-600 border-indigo-700 text-white shadow-sm"
                      : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-850 text-slate-800 dark:text-slate-350"
                  }`}>
                    {/* Message content */}
                    <div className="text-sm leading-relaxed whitespace-pre-wrap font-sans">
                      {msg.content}
                    </div>

                    {/* Citations bubble */}
                    {!isUser && msg.citations && msg.citations.length > 0 && (
                      <div className="mt-4 pt-3.5 border-t border-slate-200 dark:border-slate-850">
                        <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2.5">
                          <BookOpen className="w-3.5 h-3.5 text-indigo-500" /> Source Citations
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {msg.citations.map((cite, cIdx) => (
                            <div
                              key={cIdx}
                              className="p-2.5 bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-xl space-y-1.5"
                            >
                              <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                                <span className="truncate max-w-[70%] font-sans flex items-center gap-1">
                                  <FileText className="w-3 h-3 text-slate-400" /> {cite.documentName}
                                </span>
                                <span className="font-mono text-indigo-550 dark:text-indigo-400">
                                  Page {cite.pageNumber}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-normal">
                                "{cite.text}"
                              </p>
                              <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 justify-end pt-1">
                                Match Score: <span className="text-emerald-600 dark:text-emerald-400">{(cite.score * 100).toFixed(1)}%</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Action buttons (copy / feedback / regenerate) */}
                    {!isUser && (
                      <div className="flex items-center gap-3.5 mt-3 pt-3 border-t border-slate-150 dark:border-slate-850 text-slate-450 dark:text-slate-500 justify-between">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleCopy(msg.content, msgId)}
                            className="p-1 hover:text-indigo-500 transition-all cursor-pointer"
                            title="Copy Response"
                          >
                            {copiedMessageId === msgId ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                          {index === messages.length - 1 && (
                            <button
                              onClick={handleRegenerate}
                              className="p-1 hover:text-indigo-500 transition-all cursor-pointer"
                              title="Regenerate Response"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Thumbs up / down feedback */}
                        {msg.id && (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => triggerFeedbackModal(msg.id!, true)}
                              className={`p-1 hover:text-emerald-500 transition-all cursor-pointer ${
                                msg.feedback?.isPositive === true ? "text-emerald-500" : ""
                              }`}
                              title="Positive Feedback"
                            >
                              <ThumbsUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => triggerFeedbackModal(msg.id!, false)}
                              className={`p-1 hover:text-red-500 transition-all cursor-pointer ${
                                msg.feedback?.isPositive === false ? "text-red-500" : ""
                              }`}
                              title="Negative Feedback"
                            >
                              <ThumbsDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {isUser && (
                    <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-bold text-slate-700 dark:text-slate-350 text-xs shrink-0 select-none">
                      ME
                    </div>
                  )}
                </div>
              );
            })}

            {/* Active Streaming Message Render */}
            {streamingText && (
              <div className="flex gap-4 justify-start">
                <div className="w-8 h-8 rounded-full bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center font-bold text-indigo-500 text-xs shrink-0 select-none">
                  AI
                </div>
                <div className="max-w-[80%] rounded-2xl p-4.5 border bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-850 text-slate-800 dark:text-slate-350 shadow-sm animate-pulse-subtle">
                  <div className="text-sm leading-relaxed whitespace-pre-wrap font-sans">
                    {streamingText}
                    <span className="inline-block w-1.5 h-4 bg-indigo-500 animate-pulse ml-0.5" />
                  </div>

                  {streamingCitations.length > 0 && (
                    <div className="mt-4 pt-3.5 border-t border-slate-250 dark:border-slate-850">
                      <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2.5">
                        <BookOpen className="w-3.5 h-3.5 text-indigo-500" /> Source Citations
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {streamingCitations.map((cite, cIdx) => (
                          <div
                            key={cIdx}
                            className="p-2.5 bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-xl space-y-1.5 animate-fade-in"
                          >
                            <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                              <span className="truncate max-w-[70%] font-sans flex items-center gap-1">
                                <FileText className="w-3 h-3 text-slate-400" /> {cite.documentName}
                              </span>
                              <span className="font-mono text-indigo-550 dark:text-indigo-400">
                                Page {cite.pageNumber}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-650 dark:text-slate-300 line-clamp-2 leading-normal">
                              "{cite.text}"
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Query input area */}
          <div className="p-4 border-t border-slate-200 dark:border-slate-800">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="flex gap-3"
            >
              <input
                type="text"
                disabled={loading}
                placeholder="Ask query related to your indexed documents..."
                className="flex-1 px-4.5 py-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none rounded-xl text-sm transition-all text-slate-850 dark:text-slate-250 placeholder-slate-400"
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="px-5 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 disabled:bg-indigo-850 text-white rounded-xl shadow-md shadow-indigo-600/10 cursor-pointer flex items-center justify-center transition-all shrink-0"
              >
                {loading ? (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Send className="w-4.5 h-4.5" />
                )}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Feedback Comment Submission Modal */}
      {showFeedbackModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl space-y-4 animate-scale-up">
            <div className="flex items-center gap-2 font-display font-bold text-slate-900 dark:text-white">
              <AlertCircle className="w-5 h-5 text-indigo-500" />
              Submit Response Feedback
            </div>
            <p className="text-xs text-slate-500">
              Provide additional commentary on why the model response was {feedbackIsPositive ? "helpful" : "unhelpful"}.
            </p>
            <textarea
              className="w-full min-h-[100px] p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 focus:border-indigo-550 outline-none rounded-xl text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400"
              placeholder="Write your comments here..."
              value={feedbackComment}
              onChange={(e) => setFeedbackComment(e.target.value)}
            />
            <div className="flex justify-end gap-2.5">
              <button
                onClick={() => setShowFeedbackModal(null)}
                className="px-4 py-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-650 dark:text-slate-300 font-semibold rounded-xl text-xs transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={submitFeedback}
                className="px-4.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-xs transition-all cursor-pointer"
              >
                Submit Feedback
              </button>
            </div>
          </div>
        </div>
      )}
    </LayoutShell>
  );
}
