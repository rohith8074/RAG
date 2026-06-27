"use client";

import { useEffect, useState, useCallback } from "react";
import { LayoutShell } from "@/components/common/layout-shell";
import { useRAGStore } from "@/hooks/use-store";
import { useDropzone } from "react-dropzone";
import { 
  UploadCloud, 
  FileText, 
  Trash2, 
  ListFilter,
  CheckCircle,
  AlertCircle,
  Loader2,
  Sparkles,
  Search,
  Eye
} from "lucide-react";
import { toast } from "sonner";

interface DocumentItem {
  id: string;
  name: string;
  size: number;
  status: string;
  chunkCount: number | null;
  createdAt: string;
  summary?: {
    id: string;
    execSummary: string;
    detailedSummary: string;
    keywords: string[];
    suggestedQuestions: string[];
  } | null;
}

export default function DocumentsPage() {
  const { chunkSize, chunkOverlap, embeddingProvider } = useRAGStore();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeDocSummary, setActiveDocSummary] = useState<DocumentItem | null>(null);

  const fetchDocuments = async () => {
    try {
      const res = await fetch("/api/documents");
      if (!res.ok) throw new Error("Failed to load documents");
      const data = await res.json();
      setDocuments(data);
    } catch (err) {
      toast.error("Failed to load document catalog");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, []);

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    if (acceptedFiles.length === 0) return;
    
    const file = acceptedFiles[0];
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      toast.error("Only PDF files are supported");
      return;
    }

    setUploading(true);
    const toastId = toast.loading(`Parsing and indexing: ${file.name}...`);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("chunkSize", chunkSize.toString());
      formData.append("chunkOverlap", chunkOverlap.toString());
      formData.append("embeddingProvider", embeddingProvider);

      const res = await fetch("/api/documents/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Ingestion failed");
      }

      toast.success(`${file.name} successfully indexed!`, { id: toastId });
      fetchDocuments();
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Ingestion failed. Please check logs.", { id: toastId });
      fetchDocuments();
    } finally {
      setUploading(false);
    }
  }, [chunkSize, chunkOverlap, embeddingProvider]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "application/pdf": [".pdf"] },
    multiple: false,
    disabled: uploading,
  });

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete "${name}"? This removes all vectors and summaries.`)) return;

    const toastId = toast.loading(`Deleting ${name}...`);
    try {
      const res = await fetch(`/api/documents/${id}`, {
        method: "DELETE",
      });

      if (!res.ok) throw new Error("Deletion failed");

      toast.success("Document deleted", { id: toastId });
      if (activeDocSummary?.id === id) {
        setActiveDocSummary(null);
      }
      fetchDocuments();
    } catch (err) {
      toast.error("Failed to delete document", { id: toastId });
    }
  };

  const loadSummary = async (doc: DocumentItem) => {
    if (doc.status !== "INDEXED") {
      toast.info("Summaries are only available for fully indexed documents");
      return;
    }

    // If summary is not pre-loaded, fetch it
    if (doc.summary) {
      setActiveDocSummary(doc);
      return;
    }

    const toastId = toast.loading("Loading document summaries...");
    try {
      const res = await fetch(`/api/summary/${doc.id}`);
      if (!res.ok) throw new Error("Failed to load summaries");
      const summaryData = await res.json();
      
      const updatedDocs = documents.map((d) => 
        d.id === doc.id ? { ...d, summary: summaryData } : d
      );
      setDocuments(updatedDocs);
      setActiveDocSummary({ ...doc, summary: summaryData });
      toast.dismiss(toastId);
    } catch (err) {
      toast.error("Failed to retrieve document summaries", { id: toastId });
    }
  };

  const filteredDocs = documents.filter((doc) =>
    doc.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <LayoutShell>
      <div className="flex flex-col space-y-8 h-full">
        {/* Title */}
        <div>
          <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white font-display">
            Document Manager
          </h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">
            Upload PDF files, inspect semantic text chunks, and review document summaries.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          {/* Left panel: Upload and List (takes 2 cols) */}
          <div className="lg:col-span-2 space-y-6">
            {/* Upload Area */}
            <div
              {...getRootProps()}
              className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all duration-300 ${
                isDragActive
                  ? "border-indigo-500 bg-indigo-500/5"
                  : "border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-500/50 hover:bg-slate-50/50 dark:hover:bg-slate-900/50"
              } ${uploading ? "opacity-60 cursor-not-allowed" : ""}`}
            >
              <input {...getInputProps()} />
              <div className="flex flex-col items-center space-y-3">
                <div className="p-4 bg-indigo-500/10 rounded-2xl text-indigo-500">
                  {uploading ? (
                    <Loader2 className="w-8 h-8 animate-spin" />
                  ) : (
                    <UploadCloud className="w-8 h-8" />
                  )}
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {uploading ? "Ingesting document..." : "Drag & Drop PDF document here"}
                  </p>
                  <p className="text-xs text-slate-450 dark:text-slate-500 mt-1">
                    Or click to browse from files (Max size 10MB)
                  </p>
                </div>
              </div>
            </div>

            {/* Document Listing */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
              <div className="px-6 py-4.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/50">
                <h2 className="text-md font-bold text-slate-900 dark:text-white font-display">
                  Indexed Files
                </h2>
                
                {/* Search Bar */}
                <div className="relative w-full sm:w-60">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Search className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    placeholder="Search documents..."
                    className="w-full pl-9 pr-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-xs outline-none focus:border-indigo-550 transition-all text-slate-800 dark:text-slate-200"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
              </div>

              <div className="divide-y divide-slate-150 dark:divide-slate-850">
                {loading ? (
                  <div className="p-8 space-y-4">
                    {[...Array(2)].map((_, i) => (
                      <div key={i} className="h-10 w-full bg-slate-100 dark:bg-slate-800 rounded animate-pulse" />
                    ))}
                  </div>
                ) : filteredDocs.length === 0 ? (
                  <div className="p-16 text-center text-slate-450 dark:text-slate-500">
                    <FileText className="w-12 h-12 mx-auto mb-3" />
                    <p className="text-sm font-semibold">No documents found</p>
                    <p className="text-xs mt-0.5">Upload a PDF file to begin building your search context</p>
                  </div>
                ) : (
                  filteredDocs.map((doc) => (
                    <div key={doc.id} className="p-5 flex items-center justify-between gap-4 hover:bg-slate-50/40 dark:hover:bg-slate-950/10 transition-all">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="p-2 bg-slate-100 dark:bg-slate-950 rounded-xl text-slate-550 dark:text-slate-400 mt-0.5">
                          <FileText className="w-4.5 h-4.5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {doc.name}
                          </h3>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1 text-xs text-slate-400 dark:text-slate-500">
                            <span>{(doc.size / 1024 / 1024).toFixed(2)} MB</span>
                            <span>•</span>
                            <span>{doc.chunkCount !== null ? `${doc.chunkCount} chunks` : "processing"}</span>
                            <span>•</span>
                            <span className={`inline-flex items-center gap-1 font-semibold ${
                              doc.status === "INDEXED"
                                ? "text-emerald-600 dark:text-emerald-450"
                                : doc.status === "PROCESSING"
                                ? "text-amber-500 animate-pulse"
                                : "text-red-500"
                            }`}>
                              {doc.status === "INDEXED" && <CheckCircle className="w-3 h-3" />}
                              {doc.status === "FAILED" && <AlertCircle className="w-3 h-3" />}
                              {doc.status}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {doc.status === "INDEXED" && (
                          <button
                            onClick={() => loadSummary(doc)}
                            className="p-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-350 hover:text-indigo-650 rounded-lg transition-all cursor-pointer"
                            title="View Summary"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(doc.id, doc.name)}
                          className="p-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-950/20 text-slate-650 hover:text-red-500 dark:text-slate-350 rounded-lg transition-all cursor-pointer"
                          title="Delete File"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Right panel: Summary Drawer (takes 1 col) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-6 space-y-6">
            <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-semibold border-b border-slate-200 dark:border-slate-800 pb-4.5">
              <div className="p-2 bg-indigo-500/10 rounded-lg text-indigo-500">
                <Sparkles className="w-4 h-4" />
              </div>
              <h2 className="font-display">Document Summary</h2>
            </div>

            {activeDocSummary?.summary ? (
              <div className="space-y-6 overflow-y-auto max-h-[60vh] pr-1">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
                    File Name
                  </h3>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {activeDocSummary.name}
                  </p>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
                    Executive Summary
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-100 dark:border-slate-850">
                    {activeDocSummary.summary.execSummary}
                  </p>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
                    Detailed Summary
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-100 dark:border-slate-850 whitespace-pre-line">
                    {activeDocSummary.summary.detailedSummary}
                  </p>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
                    Keywords
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {activeDocSummary.summary.keywords.map((kw, i) => (
                      <span
                        key={i}
                        className="px-2.5 py-1 bg-indigo-500/10 text-indigo-650 dark:text-indigo-400 text-[10px] font-semibold rounded-full"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
                    Suggested Questions
                  </h3>
                  <ul className="space-y-1.5">
                    {activeDocSummary.summary.suggestedQuestions.map((q, i) => (
                      <li
                        key={i}
                        className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 px-3 py-2 rounded-lg border border-slate-100 dark:border-slate-850 list-none pl-3 relative before:content-['•'] before:absolute before:left-1 before:text-indigo-500 before:font-bold"
                      >
                        {q}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <div className="text-center py-16 text-slate-400 dark:text-slate-500">
                <Sparkles className="w-10 h-10 mx-auto mb-3 opacity-60" />
                <p className="text-xs">Select an indexed document to view summaries and suggested questions generated by LlamaIndex.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </LayoutShell>
  );
}
