'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  UploadCloud,
  Cpu,
  Database,
  Search,
  MessageSquare,
  HelpCircle,
  Sparkles,
  Shield,
  Zap,
} from 'lucide-react';

const steps = [
  {
    icon: UploadCloud,
    title: '1. Ingestion',
    desc: 'You upload a PDF, Word, Excel, SQL, or code file. We parse the text or structured spreadsheet cells, and chunk them to preserve context.',
    color: 'from-blue-500 to-indigo-500',
    glow: 'rgba(59, 130, 246, 0.15)',
  },
  {
    icon: Cpu,
    title: '2. Embedding',
    desc: 'Each text chunk is converted into a 384-dimensional vector representation using HuggingFace\'s sentence-transformers model.',
    color: 'from-indigo-500 to-purple-500',
    glow: 'rgba(99, 102, 241, 0.15)',
  },
  {
    icon: Database,
    title: '3. Vector Storage',
    desc: 'Vectors are indexed in a Pinecone vector database, allowing near-instant search and matching based on semantic meaning.',
    color: 'from-purple-500 to-pink-500',
    glow: 'rgba(168, 85, 247, 0.15)',
  },
  {
    icon: Search,
    title: '4. Retrieval',
    desc: 'When you ask a question, we search Pinecone and retrieve the most relevant sections of your document, falling back to cached store if needed.',
    color: 'from-pink-500 to-rose-500',
    glow: 'rgba(236, 72, 153, 0.15)',
  },
  {
    icon: MessageSquare,
    title: '5. AI Response',
    desc: 'The matching chunks are fed into Qwen2.5-7B-Instruct to generate a structured, factual answer constrained to your document\'s details.',
    color: 'from-rose-500 to-orange-500',
    glow: 'rgba(244, 63, 94, 0.15)',
  },
];

const faqs = [
  {
    question: 'Which file formats does the AI Document Assistant support?',
    answer: 'It supports PDF (.pdf), Word (.docx), Excel (.xlsx, .xls, .csv), SQL database scripts (.sql), and programming code files (.js, .ts, .py, .java, .cpp, .html, .css, etc.). Text and spreadsheet cells are extracted dynamically before indexing.',
  },
  {
    question: 'How does the search query find answers inside my document?',
    answer: 'It uses RAG (Retrieval-Augmented Generation). Your prompt is converted into a mathematical vector representation. We compare it against the vectorized segments of your document to extract paragraphs that share a similar meaning, rather than just matching exact keywords.',
  },
  {
    question: 'What is the Hybrid Fallback mechanism?',
    answer: 'Sometimes new indexes on remote vector databases take time to compile. If Pinecone does not return matches instantly, the backend falls back to a temporary high-performance cached document store in server memory to ensure you get responses without interruption.',
  },
  {
    question: 'Are my uploaded documents private and secure?',
    answer: 'Yes. Your uploaded files are stored temporarily in-memory and inside a transient vector index. We do not persist your documents on disk. Once you click "New Chat" or close the browser session, the text context is cleared.',
  },
];

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    },
  },
} as const;

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 100 } },
} as const;

export default function About() {
  return (
    <>
      {/* Animated background */}
      <div className="animated-bg" />
      <div className="noise-overlay" />

      <main className="relative z-10 min-h-dvh flex flex-col px-4 sm:px-6 lg:px-8 py-8 max-w-5xl mx-auto">
        {/* Navigation */}
        <header className="mb-10 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-white/50 hover:text-white/80 hover:bg-white/[0.04] border border-white/[0.04] hover:border-white/[0.08] transition-all backdrop-blur-md"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Chat
          </Link>
          <div className="flex items-center gap-1.5 text-xs text-white/30 font-medium">
            <HelpCircle className="w-4 h-4 text-indigo-400" />
            <span>Architecture & Info</span>
          </div>
        </header>

        {/* Hero Section */}
        <section className="text-center mb-16">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5 }}
          >
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/25 text-xs text-indigo-300 font-semibold mb-6">
              <Sparkles className="w-3.5 h-3.5" />
              RAG Workflow Breakdown
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight mb-4">
              How <span className="gradient-text">DocuMind</span> Works
            </h1>
            <p className="text-sm sm:text-base text-white/40 max-w-xl mx-auto leading-relaxed">
              DocuMind uses Retrieval-Augmented Generation (RAG) to scan your document and generate highly accurate responses based strictly on its contents. Here is how information flows:
            </p>
          </motion.div>
        </section>

        {/* Steps Diagram */}
        <section className="mb-20">
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="grid grid-cols-1 md:grid-cols-5 gap-6 relative"
          >
            {steps.map((step, idx) => (
              <motion.div
                key={idx}
                variants={itemVariants}
                className="glass-card p-6 flex flex-col h-full relative group"
                style={{
                  boxShadow: `0 8px 32px 0 rgba(0, 0, 0, 0.2), 0 0 16px 0 ${step.glow}`,
                }}
              >
                {/* Connecting arrow/line on desktop */}
                {idx < steps.length - 1 && (
                  <div className="hidden md:block absolute top-1/2 -right-3 transform -translate-y-1/2 z-10 w-6 h-0.5 bg-gradient-to-r from-indigo-500/30 to-purple-500/30" />
                )}

                <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${step.color} p-0.5 flex items-center justify-center mb-5 shadow-lg group-hover:scale-110 transition-transform duration-300`}>
                  <div className="w-full h-full bg-[#0a0a12]/90 rounded-[10px] flex items-center justify-center">
                    <step.icon className="w-5 h-5 text-white/90" />
                  </div>
                </div>

                <h3 className="text-base font-bold text-white/95 mb-2.5">
                  {step.title}
                </h3>
                <p className="text-xs text-white/35 leading-relaxed flex-grow">
                  {step.desc}
                </p>
              </motion.div>
            ))}
          </motion.div>
        </section>

        {/* Feature Highlights Grid */}
        <section className="mb-20 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="glass-card p-7">
            <Zap className="w-8 h-8 text-indigo-400 mb-4" />
            <h4 className="text-md font-bold text-white/90 mb-2">Sub-Second Vector Querying</h4>
            <p className="text-xs text-white/35 leading-relaxed">
              We leverage Pinecone's vector search index to perform cosine similarity calculations, extracting context snippets matching the exact concept of your question in milliseconds.
            </p>
          </div>
          <div className="glass-card p-7">
            <Shield className="w-8 h-8 text-violet-400 mb-4" />
            <h4 className="text-md font-bold text-white/90 mb-2">Volatile Memory Safety</h4>
            <p className="text-xs text-white/35 leading-relaxed">
              Security is paramount. The raw extracted text is cached on volatile server RAM and temporary index tables, rather than permanent hard-disk databases, to keep your records private.
            </p>
          </div>
          <div className="glass-card p-7">
            <Sparkles className="w-8 h-8 text-cyan-400 mb-4" />
            <h4 className="text-md font-bold text-white/90 mb-2">Zero-Hallucination Guardrails</h4>
            <p className="text-xs text-white/35 leading-relaxed">
              Our prompt injection guidelines strictly restrict the LLM to source answers directly from your document context. If the details aren't in the file, it politely states it does not know.
            </p>
          </div>
        </section>

        {/* Detailed FAQ */}
        <section className="mb-16">
          <h2 className="text-xl sm:text-2xl font-bold text-white/80 mb-8 text-center">
            Frequently Asked Questions
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {faqs.map((faq, idx) => (
              <div
                key={idx}
                className="glass-card-strong p-6 sm:p-8"
              >
                <h3 className="text-sm sm:text-base font-bold text-white/95 mb-3 flex items-start gap-2.5">
                  <span className="text-indigo-400 font-extrabold">Q:</span>
                  <span>{faq.question}</span>
                </h3>
                <p className="text-xs sm:text-sm text-white/40 leading-relaxed pl-5">
                  {faq.answer}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* CTA Banner */}
        <section className="text-center py-12 px-6 rounded-3xl bg-gradient-to-br from-indigo-500/5 to-violet-500/5 border border-indigo-500/10 backdrop-blur-2xl">
          <h2 className="text-xl sm:text-2xl font-bold text-white/90 mb-3">
            Ready to chat with your files?
          </h2>
          <p className="text-xs sm:text-sm text-white/30 mb-6 max-w-sm mx-auto">
            Upload your PDF, TXT, or MD report to find specifications, summarize sections, and extract key metrics instantly.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/35 hover:-translate-y-0.5 active:translate-y-0 transition-all"
          >
            Start Analyzing Now
          </Link>
        </section>

        {/* Footer */}
        <footer className="text-center py-8 mt-12 border-t border-white/[0.04]">
          <p className="text-[10px] text-white/20 tracking-wider">
            DocuMind • Powered by Next.js • HuggingFace Inference • Pinecone DB
          </p>
        </footer>
      </main>
    </>
  );
}
