import { useState } from "react";
import { Link } from "react-router-dom";
import { Search, TrendingUp } from "lucide-react";
import { fetchQuotes, POPULAR_NSE_STOCKS } from "../../lib/market";
import { colorForChange, formatNumber, formatPercent } from "../../lib/format";
import type { Quote } from "../../types";

export default function ResearchPage() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setSearched(true);
    const q = query.trim().toUpperCase();
    const matches = POPULAR_NSE_STOCKS.filter(
      (s) => s.symbol.startsWith(q) || s.name.toLowerCase().includes(query.toLowerCase())
    ).slice(0, 10);
    if (matches.length > 0) {
      const quotes = await fetchQuotes(matches.map((s) => ({ symbol: s.symbol, exchange: "NSE" as const })));
      setResults(quotes);
    } else {
      const quotes = await fetchQuotes([{ symbol: q, exchange: "NSE" }]);
      setResults(quotes);
    }
    setLoading(false);
  };

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      <div>
        <h1 className="section-title">Stock Research</h1>
        <p className="section-subtitle">Search NSE/BSE stocks for detailed analysis</p>
      </div>

      <form onSubmit={handleSearch} className="flex gap-3 max-w-lg">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-tertiary" />
          <input
            className="input pl-9"
            placeholder="Search symbol (e.g. RELIANCE, TCS, INFY)…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
        </div>
        <button type="submit" disabled={loading} className="btn-primary">
          {loading ? "Searching…" : "Search"}
        </button>
      </form>

      {/* Results */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card p-4 flex items-center justify-between">
              <div className="space-y-2">
                <div className="skeleton h-5 w-24" />
                <div className="skeleton h-3 w-48" />
              </div>
              <div className="skeleton h-8 w-20" />
            </div>
          ))}
        </div>
      ) : results.length > 0 ? (
        <div className="space-y-2">
          {results.map((q) => (
            <Link
              key={q.symbol}
              to={`/research/NSE/${q.symbol}`}
              className="card-hover p-4 flex items-center justify-between block transition-all"
            >
              <div>
                <div className="font-mono font-semibold text-text-primary">{q.symbol}</div>
                <div className="text-sm text-text-secondary mt-0.5">{q.companyName}</div>
              </div>
              <div className="text-right">
                <div className="tabular font-semibold text-text-primary">{formatNumber(q.price)}</div>
                <div className={`text-sm ${colorForChange(q.changePercent)}`}>
                  {formatPercent(q.changePercent)}
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : searched ? (
        <div className="text-center py-12 text-text-secondary">
          No results for "{query}". Try a different symbol.
        </div>
      ) : null}

      {/* Popular stocks */}
      {!searched && (
        <div>
          <h2 className="font-semibold text-text-primary mb-3 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-accent-blue" />
            Popular NSE Stocks
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {POPULAR_NSE_STOCKS.slice(0, 12).map((s) => (
              <Link
                key={s.symbol}
                to={`/research/NSE/${s.symbol}`}
                className="card p-3 hover:border-accent-blue/30 hover:bg-surface-hover transition-all"
              >
                <div className="font-mono font-medium text-text-primary text-sm">{s.symbol}</div>
                <div className="text-xs text-text-tertiary mt-0.5 truncate">{s.name}</div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
