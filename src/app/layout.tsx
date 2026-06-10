import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "AI Document Assistant — Chat with your PDFs",
  description:
    "Upload any PDF document and instantly chat with its contents using AI-powered RAG. Get summaries, extract insights, and ask questions — all in real time.",
  keywords: ["AI", "PDF", "document assistant", "RAG", "chat with documents"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} dark h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-[#06060a] text-[#eaeaf0]">{children}</body>
    </html>
  );
}
