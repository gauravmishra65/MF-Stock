import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  TrendingUp,
  PieChart,
  BarChart2,
  Search,
  Calendar,
  Bot,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Bell,
  Wallet,
  Eye,
  Activity,
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { useMarketStore } from "../lib/store";
import { useUIStore } from "../lib/store";
import { colorForChange, formatNumber, formatPercent } from "../lib/format";

interface Props {
  children: React.ReactNode;
}

const NAV_GROUPS = [
  {
    label: "Overview",
    items: [
      { to: "/",          label: "Dashboard",  icon: LayoutDashboard },
      { to: "/portfolio", label: "Portfolio",  icon: Wallet },
      { to: "/pnl",       label: "P&L",        icon: BarChart2 },
      { to: "/watchlist", label: "Watchlist",  icon: Eye },
    ],
  },
  {
    label: "Markets",
    items: [
      { to: "/market",    label: "Market",     icon: Activity },
      { to: "/research",  label: "Research",   icon: Search },
      { to: "/screener",  label: "Screener",   icon: TrendingUp },
      { to: "/events",    label: "Events",     icon: Calendar },
    ],
  },
  {
    label: "Tools",
    items: [
      { to: "/mutual-funds", label: "Mutual Funds", icon: PieChart },
      { to: "/assistant",    label: "AI Assistant", icon: Bot },
      { to: "/settings",     label: "Settings",     icon: Settings },
    ],
  },
];

export default function Layout({ children }: Props) {
  const { user, signOut } = useAuth();
  const { sidebarCollapsed, toggleSidebar } = useUIStore();
  const { indices, refreshIndices } = useMarketStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  // Close mobile nav on route change
  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  // Fetch indices on mount + every 30s during market hours
  useEffect(() => {
    void refreshIndices();
    const interval = setInterval(() => void refreshIndices(), 30_000);
    return () => clearInterval(interval);
  }, [refreshIndices]);

  const emailInitial = user?.email?.[0]?.toUpperCase() ?? "?";

  return (
    <div className="min-h-screen bg-surface-primary flex flex-col">
      {/* ── Top Nav Bar ─────────────────────────────────────── */}
      <header className="fixed top-0 left-0 right-0 z-40 h-16 border-b border-surface-border bg-surface-secondary/90 backdrop-blur-sm flex items-center">
        {/* Logo + Hamburger */}
        <div
          className={`flex items-center gap-3 px-4 h-full border-r border-surface-border transition-all duration-300 ${
            sidebarCollapsed ? "w-16" : "w-60"
          }`}
        >
          <button
            onClick={toggleSidebar}
            className="hidden md:flex h-8 w-8 rounded-button items-center justify-center text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors"
            aria-label="Toggle sidebar"
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="flex md:hidden h-8 w-8 rounded-button items-center justify-center text-text-secondary hover:text-text-primary hover:bg-surface-hover"
            aria-label="Open menu"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
          {!sidebarCollapsed && (
            <Link to="/" className="flex items-center gap-2 min-w-0">
              <div className="h-7 w-7 rounded-button bg-accent-blue grid place-items-center flex-shrink-0">
                <TrendingUp className="h-4 w-4 text-white" />
              </div>
              <div className="leading-tight truncate">
                <div className="text-sm font-semibold text-text-primary">FolioNSE</div>
                <div className="text-xs text-text-tertiary">NSE &amp; BSE Tracker</div>
              </div>
            </Link>
          )}
        </div>

        {/* Market Ticker Strip */}
        <div className="flex-1 overflow-hidden h-full flex items-center">
          {indices.length > 0 ? (
            <div className="overflow-hidden w-full">
              <div className="ticker-strip">
                {/* Duplicate for seamless loop */}
                {[...indices, ...indices].map((idx, i) => (
                  <span key={i} className="flex items-center gap-2 text-xs flex-shrink-0">
                    <span className="text-text-tertiary font-medium">{idx.name}</span>
                    <span className="font-mono font-medium text-text-primary">
                      {formatNumber(idx.lastPrice, 2)}
                    </span>
                    <span className={`font-mono text-xs ${colorForChange(idx.change)}`}>
                      {formatPercent(idx.changePercent)}
                    </span>
                    <span className="text-surface-border ml-2">│</span>
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div className="px-6 text-xs text-text-tertiary">Loading market data…</div>
          )}
        </div>

        {/* Right actions */}
        <div className="flex items-center gap-2 px-4 h-full border-l border-surface-border">
          <button
            className="h-8 w-8 rounded-button items-center justify-center text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors hidden sm:flex"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
          </button>
          <div
            className="h-8 w-8 rounded-full bg-accent-blue/20 text-accent-blue font-semibold grid place-items-center text-sm cursor-pointer hover:bg-accent-blue/30 transition-colors"
            title={user?.email}
          >
            {emailInitial}
          </div>
        </div>
      </header>

      <div className="flex flex-1 pt-16">
        {/* ── Sidebar ───────────────────────────────────────── */}
        <aside
          className={`
            fixed left-0 top-16 bottom-0 z-30 flex flex-col border-r border-surface-border bg-surface-secondary
            transition-all duration-300 ease-in-out
            ${sidebarCollapsed ? "w-16" : "w-60"}
            ${mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
          `}
        >
          <nav className="flex-1 overflow-y-auto py-4 px-2 space-y-6">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                {!sidebarCollapsed && (
                  <div className="px-3 mb-1 text-xs font-medium uppercase tracking-wider text-text-tertiary">
                    {group.label}
                  </div>
                )}
                <div className="space-y-0.5">
                  {group.items.map(({ to, label, icon: Icon }) => (
                    <NavLink
                      key={to}
                      to={to}
                      end={to === "/"}
                      className={({ isActive }) =>
                        isActive ? "sidebar-item-active" : "sidebar-item"
                      }
                      title={sidebarCollapsed ? label : undefined}
                    >
                      <Icon className="h-4 w-4 flex-shrink-0" />
                      {!sidebarCollapsed && (
                        <span className="truncate text-sm">{label}</span>
                      )}
                    </NavLink>
                  ))}
                </div>
              </div>
            ))}
          </nav>

          {/* Sign out */}
          <div className="p-2 border-t border-surface-border">
            {!sidebarCollapsed && (
              <div className="px-3 py-2 mb-1">
                <div className="text-xs text-text-tertiary truncate">{user?.email}</div>
              </div>
            )}
            <button
              onClick={() => void signOut()}
              className="sidebar-item w-full text-loss hover:bg-loss-bg"
              title={sidebarCollapsed ? "Sign out" : undefined}
            >
              <LogOut className="h-4 w-4 flex-shrink-0" />
              {!sidebarCollapsed && <span className="truncate text-sm">Sign out</span>}
            </button>
          </div>
        </aside>

        {/* Mobile overlay */}
        {mobileOpen && (
          <div
            className="fixed inset-0 z-20 bg-black/60 md:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        {/* ── Main Content ──────────────────────────────────── */}
        <main
          className={`flex-1 min-h-0 transition-all duration-300 ${
            sidebarCollapsed ? "md:pl-16" : "md:pl-60"
          }`}
        >
          <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 py-6">
            {children}
          </div>
        </main>
      </div>

      {/* ── Mobile Bottom Navigation ────────────────────────── */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-surface-border bg-surface-secondary/95 backdrop-blur-sm">
        <div className="grid grid-cols-5 h-14">
          {[
            { to: "/",          icon: LayoutDashboard, label: "Home" },
            { to: "/portfolio", icon: Wallet,          label: "Portfolio" },
            { to: "/market",    icon: Activity,        label: "Market" },
            { to: "/pnl",       icon: BarChart2,       label: "P&L" },
            { to: "/assistant", icon: Bot,             label: "AI" },
          ].map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 text-xs transition-colors ${
                  isActive ? "text-accent-blue" : "text-text-tertiary"
                }`
              }
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
