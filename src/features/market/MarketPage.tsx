import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowDownRight, ArrowUpRight, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import { useMarketStore } from "../../lib/store";
import { fetchQuotes, POPULAR_NSE_STOCKS, isMarketOpen } from "../../lib/market";
import { colorForChange, formatNumber, formatPercent, formatVolume } from "../../lib/format";
import type { Quote } from "../../types";

export default function MarketPage() {
  const { indices, refreshIndices } = useMarketStore();
  const [topStocks, setTopStocks] = useState<Quote[]>([]);
  const [loadingStocks, setLoadingStocks] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const marketOpen = isMarketOpen();

  const loadTopStocks = async () => {
    setLoadingStocks(true);
    const symbols = POPULAR_NSE_STOCKS.slice(0, 15).map((s) => ({ symbol: s.symbol, exchange: "NSE" as const }));
    const quotes = await fetchQuotes(symbols);
    setTopStocks(quotes);
    setLoadingStocks(false);
  };

  useEffect(() => {
    void refreshIndices();
    void loadTopStocks();
    const interval = setInterval(() => {
      void refreshIndices();
      void loadTopStocks();
    }, 30_000);
    return () => clearInterval(interval);
  }, [refreshIndices]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshIndices(), loadTopStocks()]);
    setRefreshing(false);
  };

  const gainers = [...topStocks].sort((a, b) => b.changePercent - a.changePercent).slice(0, 5);
  const losers  = [...topStocks].sort((a, b) => a.changePercent - b.changePercent).slice(0, 5);

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="section-title flex items-center gap-2">
            <Activity className="h-5 w-5 text-accent-blue" />
            Market Overview
          </h1>
          <div className="flex items-center gap-2 mt-1">
            <span className={`h-2 w-2 rounded-full ${marketOpen ? "bg-profit animate-pulse" : "bg-loss"}`} />
            <span className="text-xs text-text-tertiary">
              {marketOpen ? "Market Open (NSE)" : "Market Closed"}
            </span>
          </div>
        </div>
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="btn-secondary"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Indices */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {indices.length > 0 ? indices.map((idx) => (
          <div key={idx.symbol} className="card p-4">
            <div className="text-xs font-medium text-text-tertiary mb-1.5 truncate">{idx.name}</div>
            <div className="tabular text-lg font-semibold text-text-primary">
              {formatNumber(idx.lastPrice, 2)}
            </div>
            <div className={`flex items-center gap-1 text-xs mt-1 ${colorForChange(idx.change)}`}>
              {idx.change >= 0
                ? <ArrowUpRight className="h-3 w-3" />
                : <ArrowDownRight className="h-3 w-3" />}
              <span className="tabular">{formatPercent(idx.changePercent)}</span>
            </div>
          </div>
        )) : (
          Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="card p-4">
              <div className="skeleton-text mb-2 w-2/3" />
              <div className="skeleton h-7 w-full mb-2" />
              <div className="skeleton-text w-1/2" />
            </div>
          ))
        )}
      </div>

      {/* Top movers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Gainers */}
        <div className="card p-5">
          <h2 className="font-semibold text-text-primary flex items-center gap-2 mb-4">
            <TrendingUp className="h-4 w-4 text-profit" />
            Top Gainers (NSE)
          </h2>
          {loadingStocks ? (
            <SkeletonList />
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th className="text-right">Price</th>
                  <th className="text-right">Change</th>
                </tr>
              </thead>
              <tbody>
                {gainers.map((q) => (
                  <tr key={q.symbol}>
                    <td>
                      <Link
                        to={`/research/NSE/${q.symbol}`}
                        className="font-mono font-medium text-text-primary hover:text-accent-blue text-sm transition-colors"
                      >
                        {q.symbol}
                      </Link>
                      <div className="text-xs text-text-tertiary truncate max-w-32">{q.companyName}</div>
                    </td>
                    <td className="text-right tabular text-sm">{formatNumber(q.price)}</td>
                    <td className="text-right">
                      <span className="chip-profit chip">
                        <ArrowUpRight className="h-3 w-3" />
                        {formatPercent(q.changePercent)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Losers */}
        <div className="card p-5">
          <h2 className="font-semibold text-text-primary flex items-center gap-2 mb-4">
            <TrendingDown className="h-4 w-4 text-loss" />
            Top Losers (NSE)
          </h2>
          {loadingStocks ? (
            <SkeletonList />
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th className="text-right">Price</th>
                  <th className="text-right">Change</th>
                </tr>
              </thead>
              <tbody>
                {losers.map((q) => (
                  <tr key={q.symbol}>
                    <td>
                      <Link
                        to={`/research/NSE/${q.symbol}`}
                        className="font-mono font-medium text-text-primary hover:text-accent-blue text-sm transition-colors"
                      >
                        {q.symbol}
                      </Link>
                      <div className="text-xs text-text-tertiary truncate max-w-32">{q.companyName}</div>
                    </td>
                    <td className="text-right tabular text-sm">{formatNumber(q.price)}</td>
                    <td className="text-right">
                      <span className="chip-loss chip">
                        <ArrowDownRight className="h-3 w-3" />
                        {formatPercent(q.changePercent)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Most Active + All Stocks table */}
      <div className="card p-5">
        <h2 className="font-semibold text-text-primary mb-4">All Tracked Stocks — NSE</h2>
        {loadingStocks ? (
          <SkeletonList rows={8} />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th className="text-right">Price (₹)</th>
                  <th className="text-right">Change</th>
                  <th className="text-right">Change %</th>
                  <th className="text-right">Volume</th>
                  <th className="text-right">52W High</th>
                  <th className="text-right">52W Low</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {topStocks.map((q) => (
                  <tr key={q.symbol}>
                    <td>
                      <Link
                        to={`/research/NSE/${q.symbol}`}
                        className="font-mono font-medium text-sm text-text-primary hover:text-accent-blue transition-colors"
                      >
                        {q.symbol}
                      </Link>
                      <div className="text-xs text-text-tertiary truncate max-w-40">{q.companyName}</div>
                    </td>
                    <td className="text-right tabular text-sm">{formatNumber(q.price)}</td>
                    <td className={`text-right tabular text-sm ${colorForChange(q.change)}`}>
                      {q.change >= 0 ? "+" : ""}{formatNumber(q.change)}
                    </td>
                    <td className="text-right">
                      <span className={`chip text-xs ${q.changePercent >= 0 ? "chip-profit" : "chip-loss"}`}>
                        {formatPercent(q.changePercent)}
                      </span>
                    </td>
                    <td className="text-right tabular text-sm text-text-secondary">
                      {formatVolume(q.volume)}
                    </td>
                    <td className="text-right tabular text-sm text-text-secondary">
                      {q.weekHigh52 ? formatNumber(q.weekHigh52) : "—"}
                    </td>
                    <td className="text-right tabular text-sm text-text-secondary">
                      {q.weekLow52 ? formatNumber(q.weekLow52) : "—"}
                    </td>
                    <td className="text-right">
                      <Link
                        to={`/research/NSE/${q.symbol}`}
                        className="text-xs text-accent-blue hover:underline"
                      >
                        Research →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="disclaimer text-center">
        Market data provided by Yahoo Finance. Prices may be delayed 15 minutes. Not financial advice.
      </p>
    </div>
  );
}

function SkeletonList({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center justify-between">
          <div className="space-y-1">
            <div className="skeleton h-4 w-20" />
            <div className="skeleton h-3 w-32" />
          </div>
          <div className="skeleton h-5 w-16" />
        </div>
      ))}
    </div>
  );
}
