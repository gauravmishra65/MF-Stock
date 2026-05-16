import { useState } from "react";
import { Link } from "react-router-dom";
import { Filter, Search, SlidersHorizontal } from "lucide-react";
import { fetchQuotes, POPULAR_NSE_STOCKS } from "../../lib/market";
import { formatNumber, formatPercent, formatVolume } from "../../lib/format";
import type { Exchange, Quote } from "../../types";

const POPULAR_BSE_STOCKS = [
  { symbol: "RELIANCE", name: "Reliance Industries" },
  { symbol: "TCS", name: "Tata Consultancy Services" },
  { symbol: "HDFCBANK", name: "HDFC Bank" },
  { symbol: "INFY", name: "Infosys" },
  { symbol: "ICICIBANK", name: "ICICI Bank" },
  { symbol: "HINDUNILVR", name: "Hindustan Unilever" },
  { symbol: "SBIN", name: "State Bank of India" },
  { symbol: "BHARTIARTL", name: "Bharti Airtel" },
  { symbol: "ITC", name: "ITC" },
  { symbol: "KOTAKBANK", name: "Kotak Mahindra Bank" },
];

export default function ScreenerPage() {
  const [exchange, setExchange] = useState<Extract<Exchange, "NSE" | "BSE">>("NSE");
  const [results, setResults] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(false);
  const [ran, setRan] = useState(false);
  const [minChange, setMinChange] = useState("");
  const [maxChange, setMaxChange] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sortBy, setSortBy] = useState<"changePercent" | "price" | "volume">("changePercent");

  const runScreener = async () => {
    setLoading(true);
    setRan(true);
    const pool = exchange === "NSE" ? POPULAR_NSE_STOCKS : POPULAR_BSE_STOCKS;
    const symbols = pool.map((s) => ({ symbol: s.symbol, exchange }));
    let quotes = await fetchQuotes(symbols);

    if (minChange) quotes = quotes.filter((q) => q.changePercent >= Number(minChange));
    if (maxChange) quotes = quotes.filter((q) => q.changePercent <= Number(maxChange));
    if (minPrice)  quotes = quotes.filter((q) => q.price >= Number(minPrice));
    if (maxPrice)  quotes = quotes.filter((q) => q.price <= Number(maxPrice));

    quotes.sort((a, b) => b[sortBy] - a[sortBy]);
    setResults(quotes);
    setLoading(false);
  };

  const handleExchangeChange = (ex: typeof exchange) => {
    setExchange(ex);
    setResults([]);
    setRan(false);
  };

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      <div>
        <h1 className="section-title flex items-center gap-2">
          <Filter className="h-5 w-5 text-accent-blue" />
          Stock Screener
        </h1>
        <p className="section-subtitle">Filter NSE &amp; BSE stocks by price and momentum criteria</p>
      </div>

      {/* Filter panel */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-medium text-text-primary flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4" />
            Filters
          </h2>
          {/* Exchange toggle */}
          <div className="flex gap-1">
            {(["NSE", "BSE"] as const).map((ex) => (
              <button
                key={ex}
                onClick={() => handleExchangeChange(ex)}
                className={`px-3 py-1.5 text-xs font-medium rounded-button border transition-colors ${
                  exchange === ex
                    ? ex === "NSE"
                      ? "bg-nse/10 text-nse border-nse/30"
                      : "bg-bse/10 text-bse border-bse/30"
                    : "border-surface-border text-text-secondary hover:text-text-primary"
                }`}
              >
                {ex}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <label className="label">Min Change %</label>
            <input type="number" className="input" placeholder="-10" value={minChange}
              onChange={(e) => setMinChange(e.target.value)} />
          </div>
          <div>
            <label className="label">Max Change %</label>
            <input type="number" className="input" placeholder="+10" value={maxChange}
              onChange={(e) => setMaxChange(e.target.value)} />
          </div>
          <div>
            <label className="label">Min Price (₹)</label>
            <input type="number" className="input" placeholder="100" value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)} />
          </div>
          <div>
            <label className="label">Max Price (₹)</label>
            <input type="number" className="input" placeholder="10000" value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)} />
          </div>
        </div>

        <div className="flex items-center gap-4 mt-4">
          <div className="flex items-center gap-2">
            <label className="label !mb-0">Sort by:</label>
            <select className="select w-auto" value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}>
              <option value="changePercent">Change %</option>
              <option value="price">Price</option>
              <option value="volume">Volume</option>
            </select>
          </div>
          <button onClick={runScreener} disabled={loading} className="btn-primary ml-auto">
            <Search className="h-4 w-4" />
            {loading ? "Screening…" : `Run Screener (${exchange})`}
          </button>
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="card p-4 flex items-center justify-between">
              <div className="space-y-2 flex-1">
                <div className="skeleton h-4 w-24" />
                <div className="skeleton h-3 w-40" />
              </div>
              <div className="skeleton h-6 w-16" />
            </div>
          ))}
        </div>
      ) : results.length > 0 ? (
        <div className="card overflow-hidden">
          <div className="p-4 border-b border-surface-border flex items-center justify-between">
            <span className="text-sm text-text-tertiary">{results.length} stocks matched</span>
            <span className={`chip text-xs ${exchange === "NSE" ? "chip-nse" : "chip-bse"}`}>
              {exchange}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th className="text-right">Price</th>
                  <th className="text-right">Change %</th>
                  <th className="text-right">Volume</th>
                  <th className="text-right">52W High</th>
                  <th className="text-right">52W Low</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {results.map((q) => (
                  <tr key={q.symbol}>
                    <td>
                      <div className="font-mono font-semibold text-text-primary text-sm">{q.symbol}</div>
                      <div className="text-xs text-text-tertiary truncate max-w-40">{q.companyName}</div>
                    </td>
                    <td className="text-right tabular text-sm">{formatNumber(q.price)}</td>
                    <td className="text-right">
                      <span className={`chip text-xs ${q.changePercent >= 0 ? "chip-profit" : "chip-loss"}`}>
                        {formatPercent(q.changePercent)}
                      </span>
                    </td>
                    <td className="text-right tabular text-sm text-text-secondary">{formatVolume(q.volume)}</td>
                    <td className="text-right tabular text-sm text-text-secondary">
                      {q.weekHigh52 ? formatNumber(q.weekHigh52) : "—"}
                    </td>
                    <td className="text-right tabular text-sm text-text-secondary">
                      {q.weekLow52 ? formatNumber(q.weekLow52) : "—"}
                    </td>
                    <td>
                      <Link to={`/research/${exchange}/${q.symbol}`} className="text-xs text-accent-blue hover:underline">
                        Research →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : ran ? (
        <div className="card p-8 text-center text-text-secondary text-sm">
          No stocks matched your criteria. Try adjusting the filters.
        </div>
      ) : null}

      <p className="disclaimer text-center">
        Screener results based on live market data from Yahoo Finance. Not financial advice.
      </p>
    </div>
  );
}
