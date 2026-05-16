import { Calendar, Info } from "lucide-react";

// Static sample corporate events (in production, pulled from NSE/BSE APIs)
const SAMPLE_EVENTS = [
  { date: "2026-05-20", symbol: "RELIANCE",   type: "Dividend",  exchange: "NSE", detail: "₹10 per share dividend announced" },
  { date: "2026-05-22", symbol: "TCS",        type: "Earnings",  exchange: "NSE", detail: "Q4 FY26 results scheduled" },
  { date: "2026-05-25", symbol: "HDFCBANK",   type: "AGM",       exchange: "NSE", detail: "Annual General Meeting" },
  { date: "2026-05-28", symbol: "INFY",       type: "Earnings",  exchange: "NSE", detail: "Q1 FY27 results scheduled" },
  { date: "2026-06-01", symbol: "WIPRO",      type: "Bonus",     exchange: "NSE", detail: "1:1 bonus issue record date" },
  { date: "2026-06-05", symbol: "BAJFINANCE", type: "Dividend",  exchange: "NSE", detail: "₹25 interim dividend" },
  { date: "2026-06-10", symbol: "TATAMOTORS", type: "Split",     exchange: "NSE", detail: "10:1 stock split record date" },
  { date: "2026-06-15", symbol: "SBIN",       type: "Earnings",  exchange: "NSE", detail: "Q1 FY27 results" },
];

const TYPE_COLORS: Record<string, string> = {
  Dividend: "chip-profit",
  Earnings: "chip-nse",
  AGM:      "chip-neutral",
  Bonus:    "chip-profit",
  Split:    "chip-bse",
  Rights:   "chip-loss",
};

export default function EventsPage() {
  return (
    <div className="space-y-6 pb-20 md:pb-0">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="section-title flex items-center gap-2">
            <Calendar className="h-5 w-5 text-accent-blue" />
            Corporate Events
          </h1>
          <p className="section-subtitle">Dividends, earnings, bonuses, splits &amp; AGMs</p>
        </div>
      </div>

      <div className="card p-4 flex items-start gap-3 border-accent-blue/20 bg-accent-blue/5">
        <Info className="h-4 w-4 text-accent-blue flex-shrink-0 mt-0.5" />
        <p className="text-xs text-text-secondary">
          Showing sample corporate events. In production, this feeds from NSE/BSE official corporate action announcements.
        </p>
      </div>

      <div className="space-y-3">
        {SAMPLE_EVENTS.map((ev, i) => (
          <div key={i} className="card p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-4">
              <div className="text-center min-w-16">
                <div className="text-xs text-text-tertiary">{ev.date.slice(5, 7)}/{ev.date.slice(0, 4)}</div>
                <div className="text-xl font-bold text-text-primary font-mono">{ev.date.slice(8)}</div>
              </div>
              <div className="h-8 w-px bg-surface-border" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-text-primary">{ev.symbol}</span>
                  <span className={`chip chip-nse text-xs`}>{ev.exchange}</span>
                  <span className={`chip ${TYPE_COLORS[ev.type] ?? "chip-neutral"} text-xs`}>{ev.type}</span>
                </div>
                <div className="text-sm text-text-secondary mt-0.5">{ev.detail}</div>
              </div>
            </div>
            <div className="text-xs text-text-tertiary">{ev.date}</div>
          </div>
        ))}
      </div>

      <p className="disclaimer text-center">
        Corporate actions data is indicative. Always verify from NSE/BSE official announcements before acting.
      </p>
    </div>
  );
}
