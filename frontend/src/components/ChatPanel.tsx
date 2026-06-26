import { useState, useRef, useEffect } from "react";
import { Send, Bot, User, Loader } from "lucide-react";
import clsx from "clsx";
import { streamChat } from "../api/client";
import type { ChatMessage } from "../types";

const SUGGESTED = [
  "What are my biggest cost drivers?",
  "Which resources should I terminate first?",
  "How much can I save with Reserved Instances?",
  "Explain the S3 optimization recommendation",
];

interface Props {
  reportId: string;
}

export default function ChatPanel({ reportId }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: "Hi! I'm your AI cloud cost advisor. I've analyzed your AWS billing report and I'm ready to answer questions, explain recommendations, and help you prioritize cost savings. What would you like to know?",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async (text: string) => {
    if (!text.trim() || loading) return;

    const userMsg: ChatMessage = { role: "user", content: text };
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    const assistantMsg: ChatMessage = { role: "assistant", content: "" };
    setMessages(prev => [...prev, assistantMsg]);

    try {
      await streamChat(
        reportId,
        [...messages, userMsg],
        (chunk) => {
          setMessages(prev => {
            const updated = [...prev];
            updated[updated.length - 1] = {
              role: "assistant",
              content: (updated[updated.length - 1].content || "") + chunk,
            };
            return updated;
          });
        }
      );
    } catch {
      setMessages(prev => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          role: "assistant",
          content: "Sorry, I encountered an error. Please ensure Ollama is running and try again.",
        };
        return updated;
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[500px]">
      <div className="flex-1 overflow-y-auto space-y-4 pr-1">
        {messages.map((msg, i) => (
          <div
            key={i}
            className={clsx(
              "flex gap-3 animate-fade-in",
              msg.role === "user" ? "flex-row-reverse" : "flex-row"
            )}
          >
            <div className={clsx(
              "w-8 h-8 rounded-full flex items-center justify-center shrink-0",
              msg.role === "user" ? "bg-blue-600" : "bg-gray-700"
            )}>
              {msg.role === "user" ? (
                <User className="w-4 h-4 text-white" />
              ) : (
                <Bot className="w-4 h-4 text-gray-300" />
              )}
            </div>
            <div className={clsx(
              "max-w-[80%] rounded-xl px-4 py-3 text-sm leading-relaxed",
              msg.role === "user"
                ? "bg-blue-600 text-white rounded-tr-none"
                : "bg-gray-800 text-gray-200 rounded-tl-none"
            )}>
              {msg.content || (loading && i === messages.length - 1 ? (
                <Loader className="w-4 h-4 animate-spin text-gray-400" />
              ) : "")}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {messages.length === 1 && (
        <div className="py-3 flex flex-wrap gap-2">
          {SUGGESTED.map(q => (
            <button
              key={q}
              onClick={() => sendMessage(q)}
              className="text-xs text-gray-400 bg-gray-800 hover:bg-gray-700 hover:text-gray-200 border border-gray-700 px-3 py-1.5 rounded-full transition-colors"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => { e.preventDefault(); sendMessage(input); }}
        className="flex gap-2 pt-3 border-t border-gray-800"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about your cloud costs..."
          disabled={loading}
          className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-4 py-2.5 text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!input.trim() || loading}
          className="btn-primary px-4 py-2.5 flex items-center gap-1.5"
        >
          {loading ? <Loader className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </form>
    </div>
  );
}
