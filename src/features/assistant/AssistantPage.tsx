import { useRef, useState, useEffect } from "react";
import { Bot, Send, Trash2, AlertTriangle } from "lucide-react";
import { useChatStore } from "../../lib/store";
import { useStocks } from "../../lib/dataHooks";
import { useFunds } from "../../lib/dataHooks";
import { aggregate, fundMetrics, stockMetrics } from "../../lib/calculations";
import { formatMoney } from "../../lib/format";
import type { ChatMessage } from "../../types";

const SUGGESTED_QUESTIONS = [
  "Analyse my portfolio diversification",
  "Explain STCG vs LTCG tax rules in India",
  "What is the P/E ratio and how to use it?",
  "How should I think about sector allocation?",
  "What are the risks in a concentrated portfolio?",
];

export default function AssistantPage() {
  const { messages, isStreaming, addMessage, setStreaming, clearHistory } = useChatStore();
  const stocksHook = useStocks();
  const fundsHook  = useFunds();
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  // Scroll to bottom on new message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const portfolioContext = () => {
    const stocks = stocksHook.stocks;
    const funds  = fundsHook.funds;
    const mfAgg  = aggregate(funds, fundMetrics);
    const stkAgg = aggregate(stocks, stockMetrics);
    return `User portfolio: ${stocks.length} stocks, ${funds.length} mutual funds.
Stock invested: ₹${formatMoney(stkAgg.invested)}, current: ₹${formatMoney(stkAgg.current)}, P&L: ₹${formatMoney(stkAgg.gain)}.
MF invested: ₹${formatMoney(mfAgg.invested)}, current: ₹${formatMoney(mfAgg.current)}.
Top stocks: ${stocks.slice(0, 5).map((s) => `${s.ticker} (₹${s.avgPrice}×${s.quantity})`).join(", ")}.`;
  };

  const sendMessage = async (text: string) => {
    if (!text.trim() || isStreaming) return;
    setInput("");

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: "user",
      content: text.trim(),
      timestamp: new Date().toISOString(),
    };
    addMessage(userMsg);
    setStreaming(true);

    try {
      // Call Anthropic API via a CORS-safe proxy
      // In production, this goes through a Supabase Edge Function
      // For demo: we call the Anthropic API directly (needs ANTHROPIC_API_KEY in frontend env)
      const apiKey = import.meta.env.VITE_ANTHROPIC_API_KEY;

      if (!apiKey) {
        const demoMsg: ChatMessage = {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: `I'm the FolioNSE AI Assistant powered by Claude. To enable full AI capabilities, add your Anthropic API key as \`VITE_ANTHROPIC_API_KEY\` in your \`.env.local\` file.\n\nIn the meantime, here are some key points about **${text.trim()}**:\n\nThis feature integrates Claude's financial analysis capabilities to analyse your portfolio, explain investment concepts, and help you make informed decisions. Your portfolio context is automatically included in every query.`,
          timestamp: new Date().toISOString(),
        };
        addMessage(demoMsg);
        setStreaming(false);
        return;
      }

      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: "claude-haiku-4-5-20251001",
          max_tokens: 1024,
          system: `You are FolioNSE AI Assistant — a helpful financial analysis assistant for Indian retail investors.
You help users understand their portfolio, explain investment concepts, and analyse NSE/BSE stocks.
You always remind users that this is NOT financial advice and they should consult a SEBI-registered advisor.
You understand Indian financial markets, NSE, BSE, NIFTY, SENSEX, Zerodha, and SEBI regulations.
Current user portfolio context: ${portfolioContext()}
Keep responses concise, clear, and use ₹ INR for amounts.`,
          messages: [
            ...messages.slice(-10).map((m) => ({ role: m.role, content: m.content })),
            { role: "user", content: text.trim() },
          ],
        }),
      });

      if (!response.ok) throw new Error(`API error: ${response.status}`);
      const data = await response.json() as { content: Array<{ text: string }> };
      const assistantText = data.content[0]?.text ?? "Sorry, I couldn't generate a response.";

      const assistantMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: assistantText,
        timestamp: new Date().toISOString(),
      };
      addMessage(assistantMsg);
    } catch (err) {
      const errorMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: `I encountered an error processing your request. Please check your API key configuration or try again later.\n\nError: ${String(err)}`,
        timestamp: new Date().toISOString(),
      };
      addMessage(errorMsg);
    } finally {
      setStreaming(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] pb-16 md:pb-0">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="section-title flex items-center gap-2">
            <Bot className="h-5 w-5 text-accent-blue" />
            AI Assistant
          </h1>
          <p className="section-subtitle">Powered by Claude — ask anything about your portfolio</p>
        </div>
        {messages.length > 0 && (
          <button onClick={clearHistory} className="btn-ghost text-xs text-text-tertiary">
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
      </div>

      {/* Disclaimer */}
      <div className="card p-3 flex items-start gap-2 border-warning/20 bg-warning/5 mb-4 flex-shrink-0">
        <AlertTriangle className="h-4 w-4 text-warning flex-shrink-0 mt-0.5" />
        <p className="text-xs text-text-secondary">
          AI responses are for educational purposes only. This is <strong>not financial advice</strong>.
          Consult a SEBI-registered investment advisor for actual investment decisions.
        </p>
      </div>

      {/* Chat area */}
      <div className="flex-1 overflow-y-auto space-y-4 pr-1 mb-4">
        {messages.length === 0 ? (
          <div className="text-center py-8">
            <Bot className="h-12 w-12 text-accent-blue/30 mx-auto mb-4" />
            <p className="text-text-secondary mb-6">Ask me anything about investing, your portfolio, or Indian markets.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-lg mx-auto">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  onClick={() => sendMessage(q)}
                  className="card p-3 text-left text-sm text-text-secondary hover:text-text-primary hover:border-accent-blue/30 transition-all"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[80%] rounded-card px-4 py-3 text-sm ${
                  msg.role === "user"
                    ? "bg-accent-blue text-white"
                    : "card text-text-primary"
                }`}
              >
                {msg.role === "assistant" ? (
                  <div className="prose prose-invert prose-sm max-w-none">
                    {msg.content.split("\n").map((line, i) => (
                      <p key={i} className="mb-1 last:mb-0">{line}</p>
                    ))}
                  </div>
                ) : (
                  msg.content
                )}
              </div>
            </div>
          ))
        )}
        {isStreaming && (
          <div className="flex justify-start">
            <div className="card px-4 py-3 text-sm text-text-secondary flex items-center gap-2">
              <span className="flex gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-accent-blue animate-bounce" style={{ animationDelay: "0ms" }} />
                <span className="h-1.5 w-1.5 rounded-full bg-accent-blue animate-bounce" style={{ animationDelay: "150ms" }} />
                <span className="h-1.5 w-1.5 rounded-full bg-accent-blue animate-bounce" style={{ animationDelay: "300ms" }} />
              </span>
              Thinking…
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input area */}
      <div className="flex gap-3 flex-shrink-0">
        <input
          className="input flex-1"
          placeholder="Ask about your portfolio, stocks, or investment concepts…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void sendMessage(input); } }}
          disabled={isStreaming}
        />
        <button
          onClick={() => sendMessage(input)}
          disabled={!input.trim() || isStreaming}
          className="btn-primary"
        >
          <Send className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
