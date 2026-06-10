'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useDropzone } from 'react-dropzone';
import { useChat } from '@ai-sdk/react';
import {
  UploadCloud,
  FileText,
  Send,
  Loader2,
  Bot,
  CheckCircle,
  Sparkles,
  AlertCircle,
  MessageSquare,
  HelpCircle,
  Menu,
  Plus,
  Trash2,
  History,
  ArrowLeft,
  Paperclip,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import Link from 'next/link';

interface ChatSession {
  id: string;
  title: string;
  fileName: string;
  fileText: string;
  messages: any[];
  createdAt: number;
}

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [uploadError, setUploadError] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [input, setInput] = useState('');
  const [documentText, setDocumentText] = useState<string>('');
  const [documentSummary, setDocumentSummary] = useState<string>('');
  const [stagedFile, setStagedFile] = useState<File | null>(null);

  // Chat History States
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const loadingSessionId = useRef<string | null>(null);
  const sessionsRef = useRef<ChatSession[]>([]);

  // Keep sessionsRef updated with latest sessions state
  useEffect(() => {
    sessionsRef.current = sessions;
  }, [sessions]);

  const { messages, sendMessage, status, setMessages } = useChat();
  const isLoading = status === 'streaming' || status === 'submitted';

  // Load chat sessions from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem('documind_sessions');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        setSessions(parsed);
      } catch (err) {
        console.error('Failed to parse sessions from localStorage:', err);
      }
    }
    // Collapse sidebar on small screens initially
    if (window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  }, []);

  // Save messages to the active session whenever they change (only when not actively streaming)
  useEffect(() => {
    if (!activeSessionId || messages.length === 0 || isLoading) return;

    setSessions((prev) => {
      // Check if we are currently loading a session and wait for the hook's messages state to sync
      if (loadingSessionId.current === activeSessionId) {
        const session = prev.find((s) => s.id === activeSessionId);
        if (session) {
          if (JSON.stringify(session.messages) !== JSON.stringify(messages)) {
            // hook messages haven't updated to match the session yet, skip saving to avoid overwriting with stale data
            return prev;
          } else {
            // synced! clear loading status
            loadingSessionId.current = null;
          }
        }
      }

      const idx = prev.findIndex((s) => s.id === activeSessionId);
      if (idx === -1) return prev;
      
      const currentSession = prev[idx];
      // Skip if messages are identical to avoid infinite loops
      if (JSON.stringify(currentSession.messages) === JSON.stringify(messages)) {
        return prev;
      }
      
      const updated = [...prev];
      updated[idx] = {
        ...currentSession,
        messages: messages,
      };
      localStorage.setItem('documind_sessions', JSON.stringify(updated));
      return updated;
    });
  }, [messages, activeSessionId, isLoading]);

  // Synchronize document text on the server for RAG context when switching chats
  useEffect(() => {
    if (!activeSessionId) return;
    const session = sessionsRef.current.find((s) => s.id === activeSessionId);
    if (session) {
      fetch('/api/sync-context', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: session.fileName,
          fileText: session.fileText || '', // sync empty text if general chat
        }),
      })
        .then(() => {
          // If the session has a document, fetch suggestions for it
          if (session.fileText) {
            fetch('/api/suggestions')
              .then((r) => r.json())
              .then((d) => {
                if (d.suggestions && Array.isArray(d.suggestions)) {
                  setSuggestedPrompts(d.suggestions);
                }
              })
              .catch(() => {});
          } else {
            // Restore default general suggestions for general chats
            setSuggestedPrompts([
              { icon: '💬', text: 'What are the main benefits of using standard SQL databases?' },
              { icon: '📋', text: 'Help me draft an introductory paragraph for a technical report' },
              { icon: '🔍', text: 'Explain the difference between SQL and NoSQL databases' },
              { icon: '🎯', text: 'What is Retrieval-Augmented Generation (RAG)?' },
            ]);
          }
        })
        .catch((err) => console.error('Failed to sync context to server:', err));
    }
  }, [activeSessionId]);

  // Auto-scroll to newest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // Extract text content from a message's parts
  const getMessageText = (m: any): string => {
    if (m.content) return m.content;
    if (m.parts) {
      return m.parts
        .filter((p: any) => p.type === 'text')
        .map((p: any) => p.text)
        .join('');
    }
    return '';
  };

  // Helper to get file icons
  const getFileIcon = (fileName: string) => {
    const ext = fileName.split('.').pop()?.toLowerCase();
    if (ext === 'pdf') return <FileText className="w-4 h-4 text-rose-400" />;
    if (ext === 'docx') return <FileText className="w-4 h-4 text-blue-400" />;
    if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') return <FileText className="w-4 h-4 text-emerald-400" />;
    if (ext === 'sql') return <FileText className="w-4 h-4 text-cyan-400" />;
    return <FileText className="w-4 h-4 text-indigo-400" />;
  };

  // Format helper for staged file sizes
  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const idx = Math.floor(Math.log2(bytes) / 10);
    return parseFloat((bytes / Math.pow(k, idx)).toFixed(1)) + ' ' + sizes[idx];
  };

  const handleGeneralChat = (text: string) => {
    const newSession: ChatSession = {
      id: 'session_' + Date.now(),
      title: text.substring(0, 40) || 'General Chat',
      fileName: 'General AI Assistant',
      fileText: '', // No document text
      messages: [],
      createdAt: Date.now(),
    };

    setSessions((prev) => {
      const updated = [newSession, ...prev];
      localStorage.setItem('documind_sessions', JSON.stringify(updated));
      return updated;
    });

    setFile(null); // No file uploaded
    setActiveSessionId(newSession.id);
    setMessages([]);
    setIsReady(true);
    sendMessage({ text });
  };

  const handleDocumentChat = async (text: string, selectedFile: File) => {
    setIsUploading(true);
    setUploadError(false);
    setUploadStatus('Uploading and indexing document...');

    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to upload');

      const extractedText = data.documentText || '';
      setDocumentText(extractedText);
      if (data.summary) {
        setDocumentSummary(data.summary);
      }

      setUploadStatus('Document processed successfully!');
      
      // Clear staged file and set regular file state
      setStagedFile(null);
      setFile(selectedFile);

      const queryText = text.trim() || 'Summarize this document and explain its main topics.';

      if (activeSessionId) {
        // Update the existing active session
        setSessions((prev) => {
          const idx = prev.findIndex((s) => s.id === activeSessionId);
          if (idx === -1) return prev;
          const updated = [...prev];
          updated[idx] = {
            ...updated[idx],
            fileName: selectedFile.name,
            title: updated[idx].title === 'General Chat' || updated[idx].title.startsWith('General') ? selectedFile.name : updated[idx].title,
            fileText: extractedText,
          };
          localStorage.setItem('documind_sessions', JSON.stringify(updated));
          return updated;
        });

        // Sync context to server
        await fetch('/api/sync-context', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: selectedFile.name,
            fileText: extractedText,
          }),
        }).catch((err) => console.error('Failed to sync context:', err));

        setIsReady(true);
        sendMessage({ text: queryText });
      } else {
        // Create new chat session
        const newSession: ChatSession = {
          id: 'session_' + Date.now(),
          title: selectedFile.name,
          fileName: selectedFile.name,
          fileText: extractedText,
          messages: [],
          createdAt: Date.now(),
        };

        setSessions((prev) => {
          const updated = [newSession, ...prev];
          localStorage.setItem('documind_sessions', JSON.stringify(updated));
          return updated;
        });

        setActiveSessionId(newSession.id);
        setMessages([]);
        setIsReady(true);
        sendMessage({ text: queryText });
      }

      // Fetch dynamic suggestions
      fetch('/api/suggestions')
        .then((r) => r.json())
        .then((d) => {
          if (d.suggestions && Array.isArray(d.suggestions)) {
            setSuggestedPrompts(d.suggestions);
          }
        })
        .catch(() => {});

    } catch (err: any) {
      console.error(err);
      setUploadError(true);
      setUploadStatus(err.message || 'Something went wrong');
    } finally {
      setIsUploading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;

    const text = input;
    setInput('');

    if (stagedFile) {
      handleDocumentChat(text, stagedFile);
    } else {
      if (!isReady) {
        if (!text.trim()) return;
        handleGeneralChat(text);
      } else {
        if (!text.trim()) return;
        sendMessage({ text });
      }
    }
  };

  const handleSuggestionClick = (promptText: string) => {
    if (stagedFile) {
      handleDocumentChat(promptText, stagedFile);
    } else {
      if (!isReady) {
        handleGeneralChat(promptText);
      } else {
        sendMessage({ text: promptText });
      }
    }
  };

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const selectedFile = acceptedFiles[0];
    if (!selectedFile) return;

    setStagedFile(selectedFile);
    setUploadError(false);
    setUploadStatus('');

    // Focus input
    setTimeout(() => {
      const inputEl = document.getElementById('chat-input');
      if (inputEl) inputEl.focus();
    }, 50);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
      'text/csv': ['.csv'],
      'text/plain': ['.txt', '.log', '.ini'],
      'text/markdown': ['.md'],
      'application/sql': ['.sql'],
      'application/json': ['.json'],
      'text/javascript': ['.js', '.jsx', '.ts', '.tsx'],
      'text/x-python': ['.py'],
      'text/x-c': ['.c', '.cpp', '.h', '.hpp'],
      'text/x-java-source': ['.java'],
      'text/html': ['.html'],
      'text/css': ['.css'],
      'text/xml': ['.xml'],
      'text/yaml': ['.yaml', '.yml'],
      'application/x-sh': ['.sh', '.bash'],
      'text/x-go': ['.go'],
      'text/x-rust': ['.rs']
    },
    maxFiles: 1,
  });

  // Dynamic suggested prompts — general options initially, replaced by document-based ones after upload
  const [suggestedPrompts, setSuggestedPrompts] = useState([
    { icon: '💬', text: 'What are the main benefits of using standard SQL databases?' },
    { icon: '📋', text: 'Help me draft an introductory paragraph for a technical report' },
    { icon: '🔍', text: 'Explain the difference between SQL and NoSQL databases' },
    { icon: '🎯', text: 'What is Retrieval-Augmented Generation (RAG)?' },
  ]);

  const handleReset = () => {
    setIsReady(false);
    setFile(null);
    setStagedFile(null);
    setUploadStatus('');
    setUploadError(false);
    setDocumentText('');
    setDocumentSummary('');
    setActiveSessionId(null);
    setMessages([]);
    // Restore default general suggestions
    setSuggestedPrompts([
      { icon: '💬', text: 'What are the main benefits of using standard SQL databases?' },
      { icon: '📋', text: 'Help me draft an introductory paragraph for a technical report' },
      { icon: '🔍', text: 'Explain the difference between SQL and NoSQL databases' },
      { icon: '🎯', text: 'What is Retrieval-Augmented Generation (RAG)?' },
    ]);
  };

  const handleSelectSession = (session: ChatSession) => {
    setActiveSessionId(session.id);
    setMessages(session.messages || []);
    setDocumentText(session.fileText || '');
    
    // Set file state using file metadata so top bar displays it correctly
    if (session.fileText) {
      setFile(new File([], session.fileName));
    } else {
      setFile(null);
    }
    setIsReady(true);

    if (window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  };

  const handleDeleteSession = (e: React.MouseEvent, sessionId: string) => {
    e.stopPropagation();
    
    setSessions((prev) => {
      const updated = prev.filter((s) => s.id !== sessionId);
      localStorage.setItem('documind_sessions', JSON.stringify(updated));
      return updated;
    });

    if (activeSessionId === sessionId) {
      handleReset();
    }
  };

  return (
    <div className="relative h-dvh flex overflow-hidden w-full bg-[#06060a]">
      {/* Animated background */}
      <div className="animated-bg" />
      <div className="noise-overlay" />

      {/* ─── GLOBAL CHAT SIDEBAR ─── */}
      <div
        className={`app-sidebar ${
          sidebarOpen ? 'open' : 'app-sidebar-closed'
        }`}
      >
        {/* Sidebar Header */}
        <div className="p-4 border-b border-white/[0.06] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4.5 h-4.5 text-indigo-400" />
            <span className="font-bold text-sm text-white/90 tracking-tight">Chat History</span>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="md:hidden p-1.5 rounded-lg hover:bg-white/[0.06] text-white/40 hover:text-white/70"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>

        {/* Start New Chat Button */}
        <div className="p-4 flex-shrink-0">
          <button
            onClick={handleReset}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.08] hover:border-indigo-500/35 hover:bg-indigo-500/5 text-sm font-semibold text-white/80 hover:text-indigo-200 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 text-indigo-400" />
            <span>New Chat</span>
          </button>
        </div>

        {/* Chat Sessions List */}
        <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-2.5">
          {sessions.length === 0 ? (
            <div className="text-center py-10 opacity-40">
              <MessageSquare className="w-8 h-8 text-white/20 mx-auto mb-2" />
              <p className="text-xs text-white/40">No past sessions.</p>
            </div>
          ) : (
            sessions.map((session) => (
              <div
                key={session.id}
                onClick={() => handleSelectSession(session)}
                className={`sidebar-item ${
                  activeSessionId === session.id ? 'active' : ''
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 pr-2">
                  <FileText className="w-4 h-4 text-indigo-400/80 flex-shrink-0" />
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-semibold text-white/85 truncate">
                      {session.title.replace(/\.[^/.]+$/, "")}
                    </span>
                    <span className="text-[10px] text-white/30 truncate">
                      {session.fileText ? session.fileName : 'General Chat'}
                    </span>
                  </div>
                </div>
                <button
                  onClick={(e) => handleDeleteSession(e, session.id)}
                  className="sidebar-item-delete p-1 rounded hover:bg-white/[0.08] text-white/40 hover:text-white/75"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Sidebar Footer Link */}
        <div className="p-4 border-t border-white/[0.04] text-center bg-black/10 flex items-center justify-center">
          <Link
            href="/about"
            className="inline-flex items-center gap-1.5 text-xs text-white/30 hover:text-white/60 transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>How it works</span>
          </Link>
        </div>
      </div>

      {/* Mobile Drawer Overlay */}
      {sidebarOpen && (
        <div
          className="md:hidden fixed inset-0 z-20 bg-black/60 backdrop-blur-xs transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ─── MAIN CONTENT AREA ─── */}
      <div className="flex-grow flex flex-col min-w-0 h-full relative">
        {/* Floating Sidebar Toggle Button (when sidebar is closed) */}
        {!sidebarOpen && (
          <button
            onClick={() => setSidebarOpen(true)}
            className="fixed left-4 top-4 z-40 p-2 rounded-xl bg-white/[0.04] border border-white/[0.06] backdrop-blur-md text-white/50 hover:text-white/80 hover:bg-white/[0.08] transition-all shadow-lg cursor-pointer"
          >
            <Menu className="w-4.5 h-4.5" />
          </button>
        )}

        {/* ── Top Bar (Navigation) ── */}
        <div className="flex-shrink-0 border-b border-white/[0.06] bg-white/[0.02] backdrop-blur-xl">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {!sidebarOpen && <div className="w-8" />}
              <div className="w-7 h-7 rounded-lg bg-indigo-500/10 border border-indigo-500/15 flex items-center justify-center">
                {isReady && file?.name ? (
                  <FileText className="w-3.5 h-3.5 text-indigo-400" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                )}
              </div>
              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-white/40 leading-none mb-0.5">
                  {isReady && file?.name ? 'Chatting with' : 'AI Assistant'}
                </span>
                <span className="text-sm font-semibold text-white/85 max-w-[200px] sm:max-w-xs truncate">
                  {isReady && file?.name ? file.name : 'DocuMind General Chat'}
                </span>
              </div>
            </div>
            
            <div className="flex items-center gap-2">
              <Link
                id="chat-about-link"
                href="/about"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white/40 hover:text-white/70 hover:bg-white/[0.06] border border-transparent hover:border-white/[0.08] transition-all"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>About</span>
              </Link>
              {isReady && (
                <button
                  id="upload-new-btn"
                  onClick={handleReset}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white/40 hover:text-white/70 hover:bg-white/[0.06] border border-transparent hover:border-white/[0.08] transition-all cursor-pointer"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>New Chat</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ── Main Area (Scrollable body) ── */}
        <div className="flex-1 overflow-y-auto min-h-0">
          {!isReady ? (
            /* Upload Landing Layout */
            <div className="w-full max-w-2xl mx-auto px-4 py-8 sm:py-12 flex flex-col justify-center min-h-[75vh]">
              {/* Header */}
              <header className="text-center mb-6 pt-2">
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5 }}
                >
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.06] text-xs text-white/40 font-medium mb-4">
                    <Sparkles className="w-3 h-3 text-indigo-400 animate-pulse" />
                    Interact instantly with or without a document
                  </div>

                  <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-3">
                    <span className="gradient-text">AI Document</span>
                    <br className="sm:hidden" />{' '}
                    <span className="text-white/90">Assistant</span>
                  </h1>

                  <p className="text-sm text-white/35 max-w-md mx-auto leading-relaxed">
                    Upload a PDF, Word, Excel, SQL, or code file to analyze,
                    or ask a question directly to start a general chat.
                  </p>
                </motion.div>
              </header>

              {/* Upload Zone */}
              <AnimatePresence mode="wait">
                <motion.div
                  key="upload"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 }}
                  className="flex flex-col items-center justify-center mb-8"
                >
                  <div
                    {...getRootProps()}
                    id="pdf-dropzone"
                    className={`dropzone w-full p-6 sm:p-10 flex flex-col items-center justify-center cursor-pointer ${
                      isDragActive ? 'active' : ''
                    } ${stagedFile ? 'border-indigo-500/40 bg-indigo-500/[0.02]' : ''}`}
                  >
                    <input {...getInputProps()} />

                    <div className="float-icon mb-3">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500/15 to-violet-500/15 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                        {stagedFile ? getFileIcon(stagedFile.name) : <UploadCloud className="w-6 h-6" />}
                      </div>
                    </div>

                    <p className="text-sm sm:text-base font-semibold text-white/80 mb-1 text-center">
                      {isDragActive 
                        ? 'Drop your document here...' 
                        : stagedFile 
                        ? `Staged: ${stagedFile.name}` 
                        : 'Drag & drop a document'}
                    </p>
                    <p className="text-[11px] text-white/30 mb-2">
                      {stagedFile ? 'Click or drop another file to change' : 'or click to browse files'}
                    </p>

                    <div className="flex items-center gap-1.5 text-[10px] text-white/20">
                      <FileText className="w-3 h-3" />
                      <span>PDF, DOCX, XLSX, SQL, TXT, MD, Code • Max 10MB</span>
                    </div>
                  </div>

                  {/* Upload Status */}
                  <AnimatePresence>
                    {(file || stagedFile || uploadStatus) && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="mt-4 flex flex-col items-center gap-2"
                      >
                        <div className="file-badge">
                          <FileText className="w-3.5 h-3.5" />
                          <span className="max-w-[200px] truncate">{file?.name || stagedFile?.name || 'Processing...'}</span>
                        </div>

                        {uploadStatus && (
                          <div
                            className={`status-pill ${
                              isUploading
                                ? 'processing'
                                : uploadError
                                ? 'error'
                                : 'success'
                            }`}
                          >
                            {isUploading && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            )}
                            {!isUploading && !uploadError && (
                              <CheckCircle className="w-3.5 h-3.5" />
                            )}
                            {uploadError && (
                              <AlertCircle className="w-3.5 h-3.5" />
                            )}
                            <span>{uploadStatus}</span>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              </AnimatePresence>

              {/* Suggestions Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-xl mx-auto">
                {suggestedPrompts.map((prompt, i) => (
                  <button
                    key={i}
                    onClick={() => handleSuggestionClick(prompt.text)}
                    className="suggestion-chip px-4 py-3.5 flex items-start gap-3 text-xs leading-snug"
                  >
                    <span className="text-sm mt-px">{prompt.icon}</span>
                    <span className="text-left font-medium">{prompt.text}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            /* Chat Messages Layout */
            <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 min-h-full flex flex-col">
              {messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center my-auto py-12 text-center w-full max-w-xl mx-auto">
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4 }}
                    className="mb-8"
                  >
                    <div className="w-12 h-12 rounded-xl bg-indigo-500/10 border border-indigo-500/15 flex items-center justify-center mx-auto mb-4 text-indigo-400">
                      {file?.name ? (
                        getFileIcon(file.name)
                      ) : (
                        <Sparkles className="w-6 h-6" />
                      )}
                    </div>
                    <h2 className="text-xl font-bold text-white/95 mb-2">
                      {file?.name ? `Ready to chat with ${file.name.replace(/\.[^/.]+$/, "")}` : 'DocuMind AI Assistant'}
                    </h2>
                    <p className="text-xs text-white/40 max-w-md mx-auto">
                      {file?.name
                        ? 'Choose a suggested question below or write your own to start exploring the document.'
                        : 'Ask any general query or attach a document below to get started.'}
                    </p>
                  </motion.div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
                    {suggestedPrompts.map((prompt, i) => (
                      <button
                        key={i}
                        onClick={() => handleSuggestionClick(prompt.text)}
                        className="suggestion-chip px-4 py-3.5 flex items-start gap-3 text-xs leading-snug"
                      >
                        <span className="text-sm mt-px">{prompt.icon}</span>
                        <span className="text-left font-medium">{prompt.text}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  {messages.map((m: any) => (
                    <motion.div
                      key={m.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex gap-3 ${
                        m.role === 'user' ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {m.role === 'assistant' && (
                        <div className="bot-avatar mt-1 flex-shrink-0">
                          <Bot className="w-4 h-4 text-indigo-400/80" />
                        </div>
                      )}
                      <div
                        className={`max-w-[85%] sm:max-w-[80%] px-4 py-3 ${
                          m.role === 'user' ? 'msg-user' : 'msg-bot'
                        }`}
                      >
                        {m.role === 'user' ? (
                          <p className="text-sm sm:text-[0.925rem] whitespace-pre-wrap leading-relaxed">
                            {getMessageText(m)}
                          </p>
                        ) : (
                          <div className="markdown-content">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                              {getMessageText(m)}
                            </ReactMarkdown>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  ))}

                  {/* Typing indicator */}
                  {isLoading &&
                    messages[messages.length - 1]?.role === 'user' && (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="flex gap-3 justify-start"
                      >
                        <div className="bot-avatar mt-1 flex-shrink-0">
                          <Bot className="w-4 h-4 text-indigo-400/80" />
                        </div>
                        <div className="msg-bot px-5 py-4">
                          <div className="dots-loader">
                            <span></span>
                            <span></span>
                            <span></span>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Input Bar (Always visible bottom) ── */}
        <div className="flex-shrink-0 border-t border-white/[0.06] bg-[#0a0a12]/80 backdrop-blur-xl">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3 sm:py-4">
            <form
              onSubmit={handleFormSubmit}
              className="relative flex flex-col bg-white/[0.04] border border-white/[0.08] rounded-2xl p-2.5 focus-within:border-indigo-500/30 transition-colors"
            >
              {/* Staged File Preview */}
              {stagedFile && (
                <div className="flex items-center gap-2 mb-2 px-2.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/[0.06] w-fit max-w-full staged-preview-anim">
                  <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/15 flex items-center justify-center text-indigo-400 flex-shrink-0">
                    {getFileIcon(stagedFile.name)}
                  </div>
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-xs font-semibold text-white/80 truncate max-w-[180px] sm:max-w-[240px]">
                      {stagedFile.name}
                    </span>
                    <span className="text-[10px] text-white/30">
                      {formatFileSize(stagedFile.size)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStagedFile(null)}
                    className="p-1 rounded-md hover:bg-white/[0.08] text-white/40 hover:text-white/70 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Main Input Row */}
              <div className="flex items-center gap-2 w-full">
                {/* Hidden File Input */}
                <input
                  type="file"
                  id="attachment-input"
                  className="hidden"
                  onChange={(e) => {
                    const selected = e.target.files?.[0];
                    if (selected) {
                      setStagedFile(selected);
                      e.target.value = '';
                    }
                  }}
                  accept=".pdf,.docx,.xlsx,.xls,.csv,.txt,.log,.ini,.md,.sql,.json,.js,.jsx,.ts,.tsx,.py,.c,.cpp,.h,.hpp,.java,.html,.css,.xml,.yaml,.yml,.sh,.bash,.go,.rs"
                />

                {/* Attachment Button */}
                <button
                  type="button"
                  onClick={() => document.getElementById('attachment-input')?.click()}
                  className="p-2 rounded-xl text-white/40 hover:text-white/70 hover:bg-white/[0.06] transition-all cursor-pointer flex-shrink-0"
                  title="Attach a file"
                >
                  <Paperclip className="w-4.5 h-4.5" />
                </button>

                <input
                  id="chat-input"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={
                    stagedFile
                      ? "Ask anything about this document..."
                      : isReady && file?.name
                      ? "Ask anything about the document..."
                      : "Type a query or attach a file to start..."
                  }
                  className="flex-grow bg-transparent border-none outline-none text-sm text-white/90 placeholder:text-white/25 py-2"
                />

                <button
                  id="send-btn"
                  type="submit"
                  disabled={isLoading || (!input?.trim() && !stagedFile)}
                  className="send-btn w-9 h-9 flex items-center justify-center flex-shrink-0 cursor-pointer"
                >
                  {isLoading ? (
                    <Loader2 className="w-4.5 h-4.5 animate-spin text-white/60" />
                  ) : (
                    <Send className="w-4.5 h-4.5" />
                  )}
                </button>
              </div>
            </form>
            <p className="text-center text-[10px] text-white/15 mt-2">
              DocuMind AI Assistant • Responses powered by HuggingFace LLM
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
