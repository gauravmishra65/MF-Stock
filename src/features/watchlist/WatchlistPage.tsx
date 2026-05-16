import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, Eye, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { useWatchlist } from "../../lib/holdingsHooks";
import { fetchQuotes } from "../../lib/market";
import { colorForChange, formatNumber, formatPercent } from "../../lib/format";
import type { Quote } from "../../types";

export default function WatchlistPage() {
  const { items, loading, removeItem } = useWatchlist();
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [refreshing, setRefreshing] = useState(false);

  const loadQuotes = async () => {
    if (!items.length) return;
    setRefreshing(true);
    const symbols = items.map((w) => ({ symbol: w.symbol, exchange: w.exchange }));
    const qs = await fetchQuotes(symbols);
    const map: Record<string, Quote> = {};
    for (const q of qs) map[q.symbol] = q;
    setQuotes(map);
    setRefreshing(false);
  };

  useEffect(() => { if (items.length) void loadQuotes(); }, [items.length]);

  const handleRemove = async (id: string, symbol: string) => {
    const { error } = await removeItem(id);
    if (error) toast.error(error);
    else toast.success(`${symbol} removed`);
  };

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="section-title flex items-center gap-2">
            <Eye className="h-5 w-5 text-accent-blue" />
            Watchlist
          </h1>
          <p className="section-subtitle">Track stocks without owning them</p>
        </div>
        <div className="flex gap-2">
          <button onClick={loadQuotes} disabled={refreshing} className="btn-secondary">
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          </button>
          <Link to="/research" className="btn-primary">
            <Plus className="h-4 w-4" /> Add to Watchlist
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card p-4 flex items-center justify-between">
              <div className="space-y-2">
                <div className="skeleton h-5 w-24" />
                <div className="skeleton h-3 w-40" />
              </div>
              <div className="skeleton h-8 w-24" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="card p-12 text-center">
          <Eye className="h-10 w-10 text-text-tertiary mx-auto mb-3" />
          <h2 className="font-medium text-text-primary mb-2">Your watchlist is empty</h2>
          <p className="text-text-secondary text-sm mb-6">
            Search for stocks on the Research page and click Watch to add them here.
          </p>
          <Link to="/research" className="btn-primary">
            <Search className="h-4 w-4" /> Search Stocks
          </Link>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="data-table">
            <thead>
              <tr>
                <th>Symbol</th>
                <th>Exchange</th>
                <th className="text-right">Price (₹)</th>
                <th className="text-right">Change</th>
                <th className="text-right">Change %</th>
                <th className="text-right">Alert Price</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const q = quotes[item.symbol];
                return (
                  <tr key={item.id}>
                    <td>
                      <Link
                        to={`/research/${item.exchange}/${item.symbol}`}
                        className="font-mono font-semibold text-text-primary hover:text-accent-blue text-sm transition-colors"
                      >
                        {item.symbol}
                      </Link>
                      <div className="text-xs text-text-tertiary">{item.companyName}</div>
                    </td>
                    <td>
                      <span className={`chip ${item.exchange === "NSE" ? "chip-nse" : "chip-bse"}`}>
                        {item.exchange}
                      </span>
                    </td>
                    <td className="text-right tabular text-sm">
                      {q ? formatNumber(q.price) : <span className="skeleton h-4 w-16 block ml-auto" />}
                    </td>
                    <td className={`text-right tabular text-sm ${q ? colorForChange(q.change) : ""}`}>
                      {q ? (q.change >= 0 ? "+" : "") + formatNumber(q.change) : "—"}
                    </td>
                    <td className="text-right">
                      {q ? (
                        <span className={`chip text-xs ${q.changePercent >= 0 ? "chip-profit" : "chip-loss"}`}>
                          {formatPercent(q.changePercent)}
                        </span>
                      ) : "—"}
                    </td>
                    <td className="text-right text-sm text-text-tertiary">
                      {item.alertPrice ? (
                        <span className="flex items-center justify-end gap-1">
                          <Bell className="h-3 w-3 text-warning" />
                          ₹{formatNumber(item.alertPrice)}
                        </span>
                      ) : "—"}
                    </td>
                    <td className="text-right">
                      <button
                        onClick={() => handleRemove(item.id, item.symbol)}
                        className="btn-danger !p-1.5"
                        title="Remove"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
