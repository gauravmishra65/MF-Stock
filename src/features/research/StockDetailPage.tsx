import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  ArrowLeft, ArrowDownRight, ArrowUpRight, Eye, EyeOff,
  TrendingUp, BarChart2, AlertTriangle,
} from "lucide-react";
import {
  Area, AreaChart, ResponsiveContainer, XAxis, YAxis, Tooltip,
} from "recharts";
import { fetchQuote, fetchHistory, calcRSI, calcSMA, calcMACD, calcBollingerBands, calcLinearRegression } from "../../lib/market";
import { useWatchlist } from "../../lib/holdingsHooks";
import { colorForChange, formatNumber, formatPercent, formatVolume } from "../../lib/format";
import type { Exchange, OHLCVCandle, Quote, SignalDirection, TechnicalSignal } from "../../types";
import toast from "react-hot-toast";

type Range = "1d" | "5d" | "1mo" | "3mo" | "6mo" | "1y" | "5y";

const RANGE_OPTIONS: Array<{ label: string; value: Range; interval: "1m" | "5m" | "1d" | "1wk" | "1mo" }> = [
  { label: "1D",  value: "1d",  interval: "5m"  },
  { label: "1W",  value: "5d",  interval: "5m"  },
  { label: "1M",  value: "1mo", interval: "1d"  },
  { label: "3M",  value: "3mo", interval: "1d"  },
  { label: "6M",  value: "6mo", interval: "1d"  },
  { label: "1Y",  value: "1y",  interval: "1d"  },
  { label: "5Y",  value: "5y",  interval: "1mo" },
];

function signalColor(s: SignalDirection) {
  if (s === "BUY")  return "text-profit bg-profit-bg";
  if (s === "SELL") return "text-loss bg-loss-bg";
  return "text-text-secondary bg-surface-border";
}

export default function StockDetailPage() {
  const { exchange = "NSE", symbol = "" } = useParams<{ exchange: string; symbol: string }>();
  const navigate = useNavigate();
  const watchlistHook = useWatchlist();

  const [quote, setQuote] = useState<Quote | null>(null);
  const [candles, setCandles] = useState<OHLCVCandle[]>([]);
  const [range, setRange] = useState<Range>("1y");
  const [loadingQuote, setLoadingQuote] = useState(true);
  const [loadingChart, setLoadingChart] = useState(true);

  const isWatching = watchlistHook.isWatching(symbol, exchange as Exchange);

  const loadQuote = async () => {
    setLoadingQuote(true);
    const q = await fetchQuote(symbol, exchange as Exchange);
    setQuote(q);
    setLoadingQuote(false);
  };

  const loadChart = async (r: Range) => {
    setLoadingChart(true);
    const opt = RANGE_OPTIONS.find((o) => o.value === r)!;
    const data = await fetchHistory(symbol, exchange as Exchange, r, opt.interval);
    setCandles(data);
    setLoadingChart(false);
  };

  useEffect(() => {
    void loadQuote();
    void loadChart(range);
  }, [symbol, exchange]);

  const handleRangeChange = (r: Range) => {
    setRange(r);
    void loadChart(r);
  };

  const toggleWatchlist = async () => {
    if (isWatching) {
      const item = watchlistHook.items.find((w) => w.symbol === symbol && w.exchange === exchange);
      if (item) {
        const { error } = await watchlistHook.removeItem(item.id);
        if (error) toast.error(error);
        else toast.success(`${symbol} removed from watchlist`);
      }
    } else {
      const { error } = await watchlistHook.addItem(
        symbol, quote?.companyName ?? symbol, exchange as Exchange
      );
      if (error) toast.error(error);
      else toast.success(`${symbol} added to watchlist`);
    }
  };

  // Technical signals
  const closes = candles.map((c) => c.close);
  const rsiValues = calcRSI(closes, 14);
  const currentRSI = rsiValues[rsiValues.length - 1];
  const sma50  = calcSMA(closes, 50);
  const sma200 = calcSMA(closes, 200);
  const lastSMA50  = sma50[sma50.length - 1];
  const lastSMA200 = sma200[sma200.length - 1];
  const { macd, signal } = calcMACD(closes);
  const lastMACD   = macd[macd.length - 1];
  const lastSignal = signal[signal.length - 1];
  const { upper, lower } = calcBollingerBands(closes);
  const lastClose  = closes[closes.length - 1] ?? 0;
  const lastUpper  = upper[upper.length - 1];
  const lastLower  = lower[lower.length - 1];

  const avgVol = candles.slice(-20).reduce((a, c) => a + c.volume, 0) / 20;
  const lastVol = candles[candles.length - 1]?.volume ?? 0;
  const volRatio = avgVol > 0 ? lastVol / avgVol : 1;

  const regression = closes.length >= 20 ? calcLinearRegression(closes, 14) : null;

  const signals: TechnicalSignal[] = [
    {
      name: "RSI (14)",
      value: isFinite(currentRSI) ? currentRSI.toFixed(1) : "—",
      signal: !isFinite(currentRSI) ? "NEUTRAL"
        : currentRSI < 30 ? "BUY"
        : currentRSI > 70 ? "SELL"
        : "NEUTRAL",
      description: !isFinite(currentRSI) ? "Insufficient data"
        : currentRSI < 30 ? "Oversold — potential bounce"
        : currentRSI > 70 ? "Overbought — potential pullback"
        : "Neutral range",
    },
    {
      name: "SMA 50 / 200",
      value: lastSMA50 && lastSMA200 ? `${formatNumber(lastSMA50)} / ${formatNumber(lastSMA200)}` : "—",
      signal: lastSMA50 && lastSMA200
        ? lastSMA50 > lastSMA200 ? "BUY" : "SELL"
        : "NEUTRAL",
      description: lastSMA50 && lastSMA200
        ? lastSMA50 > lastSMA200 ? "Golden Cross — bullish trend"
        : "Death Cross — bearish trend"
        : "Insufficient data (need 200+ days)",
    },
    {
      name: "MACD",
      value: isFinite(lastMACD) ? lastMACD.toFixed(2) : "—",
      signal: isFinite(lastMACD) && isFinite(lastSignal)
        ? lastMACD > lastSignal ? "BUY" : "SELL"
        : "NEUTRAL",
      description: isFinite(lastMACD)
        ? lastMACD > lastSignal ? "Bullish crossover" : "Bearish crossover"
        : "Insufficient data",
    },
    {
      name: "Bollinger Bands",
      value: lastClose > 0 ? `${formatNumber(lastClose)}` : "—",
      signal: lastClose > 0 && isFinite(lastLower) && isFinite(lastUpper)
        ? lastClose <= lastLower ? "BUY"
        : lastClose >= lastUpper ? "SELL"
        : "NEUTRAL"
        : "NEUTRAL",
      description: lastClose > 0 && isFinite(lastLower) && isFinite(lastUpper)
        ? lastClose <= lastLower ? "Near lower band — potential reversal"
        : lastClose >= lastUpper ? "Near upper band — potential pullback"
        : "Within bands — neutral"
        : "Insufficient data",
    },
    {
      name: "Volume",
      value: `${volRatio.toFixed(1)}x avg`,
      signal: volRatio > 2 ? "BUY" : volRatio < 0.5 ? "SELL" : "NEUTRAL",
      description: volRatio > 2 ? "High volume — strong momentum"
        : volRatio < 0.5 ? "Low volume — weak momentum"
        : "Normal volume",
    },
  ];

  const bullishCount = signals.filter((s) => s.signal === "BUY").length;
  const overallSignal: SignalDirection =
    bullishCount >= 3 ? "BUY" : bullishCount <= 1 ? "SELL" : "NEUTRAL";

  // Chart data
  const chartData = candles.slice(-120).map((c, i) => ({
    date: c.date,
    close: c.close,
    sma50: sma50[closes.length - candles.slice(-120).length + i],
  }));

  const minClose = Math.min(...chartData.map((c) => c.close).filter(Boolean)) * 0.99;
  const maxClose = Math.max(...chartData.map((c) => c.close).filter(Boolean)) * 1.01;

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      {/* Back nav */}
      <button onClick={() => navigate(-1)} className="btn-ghost !px-0 text-text-secondary">
        <ArrowLeft className="h-4 w-4" />
        Back
      </button>

      {/* Header */}
      {loadingQuote ? (
        <div className="space-y-2">
          <div className="skeleton h-8 w-48" />
          <div className="skeleton h-4 w-72" />
        </div>
      ) : quote ? (
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-text-primary font-mono">{symbol}</h1>
              <span className={`chip ${exchange === "NSE" ? "chip-nse" : "chip-bse"}`}>{exchange}</span>
            </div>
            <p className="text-text-secondary mt-0.5">{quote.companyName}</p>
            <div className="flex items-center gap-4 mt-3">
              <span className="tabular text-3xl font-bold text-text-primary">
                ₹{formatNumber(quote.price)}
              </span>
              <div className={`flex items-center gap-1 text-sm ${colorForChange(quote.change)}`}>
                {quote.change >= 0
                  ? <ArrowUpRight className="h-4 w-4" />
                  : <ArrowDownRight className="h-4 w-4" />}
                <span className="tabular">
                  {quote.change >= 0 ? "+" : ""}{formatNumber(quote.change)} ({formatPercent(quote.changePercent)})
                </span>
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={toggleWatchlist}
              className={isWatching ? "btn-secondary" : "btn-ghost"}
            >
              {isWatching ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              {isWatching ? "Unwatch" : "Watch"}
            </button>
            <Link to="/portfolio" className="btn-primary">
              <TrendingUp className="h-4 w-4" /> Add to Portfolio
            </Link>
          </div>
        </div>
      ) : (
        <div className="card p-6 text-center text-text-secondary">
          Could not load data for {symbol}. Try a different symbol.
        </div>
      )}

      {/* Key stats */}
      {quote && (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
          {[
            { label: "Open",       value: formatNumber(quote.open) },
            { label: "High",       value: formatNumber(quote.high) },
            { label: "Low",        value: formatNumber(quote.low) },
            { label: "Prev Close", value: formatNumber(quote.previousClose) },
            { label: "Volume",     value: formatVolume(quote.volume) },
            { label: "P/E",        value: quote.pe ? formatNumber(quote.pe, 1) : "—" },
          ].map((stat) => (
            <div key={stat.label} className="card p-3 text-center">
              <div className="text-xs text-text-tertiary mb-1">{stat.label}</div>
              <div className="tabular text-sm font-medium text-text-primary">{stat.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Chart */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-text-primary flex items-center gap-2">
            <BarChart2 className="h-4 w-4 text-accent-blue" />
            Price Chart
          </h2>
          <div className="flex gap-1">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => handleRangeChange(opt.value)}
                className={`px-2.5 py-1 text-xs rounded-badge transition-colors ${
                  range === opt.value
                    ? "bg-accent-blue text-white"
                    : "text-text-tertiary hover:text-text-primary hover:bg-surface-hover"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="h-64">
          {loadingChart ? (
            <div className="h-full flex items-center justify-center">
              <div className="skeleton h-full w-full" />
            </div>
          ) : chartData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-text-tertiary text-sm">
              No chart data available
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="priceGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor={quote && quote.change >= 0 ? "#10B981" : "#EF4444"} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={quote && quote.change >= 0 ? "#10B981" : "#EF4444"} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="date"
                  tick={{ fill: "#475569", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  domain={[minClose, maxClose]}
                  tick={{ fill: "#475569", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `₹${formatNumber(v, 0)}`}
                  width={70}
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    return (
                      <div className="card px-3 py-2 text-xs space-y-1">
                        <div className="text-text-tertiary">{label as string}</div>
                        <div className="font-mono font-medium text-text-primary">
                          ₹{formatNumber(payload[0].value as number)}
                        </div>
                      </div>
                    );
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="close"
                  stroke={quote && quote.change >= 0 ? "#10B981" : "#EF4444"}
                  strokeWidth={2}
                  fill="url(#priceGrad)"
                  dot={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Technical Signals */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-text-primary">Technical Signals</h2>
          <span className={`chip font-medium ${signalColor(overallSignal)}`}>
            Overall: {overallSignal} ({bullishCount}/{signals.length} bullish)
          </span>
        </div>
        <div className="space-y-3">
          {signals.map((sig) => (
            <div
              key={sig.name}
              className="flex items-center justify-between py-2 border-b border-surface-border/50 last:border-0"
            >
              <div>
                <div className="text-sm font-medium text-text-primary">{sig.name}</div>
                <div className="text-xs text-text-tertiary mt-0.5">{sig.description}</div>
              </div>
              <div className="flex items-center gap-3">
                <span className="tabular text-sm text-text-secondary">{sig.value}</span>
                <span className={`chip text-xs font-medium ${signalColor(sig.signal)}`}>
                  {sig.signal}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Price Target */}
      {regression && (
        <div className="card p-5">
          <h2 className="font-semibold text-text-primary mb-3 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-warning" />
            14-Day Price Target (Linear Regression)
          </h2>
          <div className="flex items-center gap-6">
            <div>
              <div className="text-xs text-text-tertiary">Current</div>
              <div className="tabular text-xl font-bold text-text-primary">₹{formatNumber(lastClose)}</div>
            </div>
            <div className="text-2xl text-text-tertiary">→</div>
            <div>
              <div className="text-xs text-text-tertiary">14-Day Target</div>
              <div className={`tabular text-xl font-bold ${colorForChange(regression.target - lastClose)}`}>
                ₹{formatNumber(regression.target)}
              </div>
              <div className={`text-xs mt-0.5 ${colorForChange(regression.target - lastClose)}`}>
                {formatPercent(((regression.target - lastClose) / lastClose) * 100)}
              </div>
            </div>
            <div>
              <div className="text-xs text-text-tertiary">R² Confidence</div>
              <div className="text-sm font-medium text-text-primary">{regression.confidence.toFixed(1)}%</div>
            </div>
          </div>
          <p className="disclaimer mt-4">
            This prediction is based on historical price data using linear regression — NOT financial advice.
            Consult a SEBI-registered advisor before investing.
          </p>
        </div>
      )}
    </div>
  );
}
