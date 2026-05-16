import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Toaster } from "react-hot-toast";
import Layout from "./components/Layout";
import AuthPage from "./features/auth/AuthPage";
import { useAuth } from "./lib/auth";
import { useUIStore } from "./lib/store";

// ── Lazy-loaded pages ────────────────────────────────────────
const DashboardPage    = lazy(() => import("./features/dashboard/DashboardPage"));
const PortfolioPage    = lazy(() => import("./features/portfolio/PortfolioPage"));
const PnLPage          = lazy(() => import("./features/pnl/PnLPage"));
const WatchlistPage    = lazy(() => import("./features/watchlist/WatchlistPage"));
const MarketPage       = lazy(() => import("./features/market/MarketPage"));
const ResearchPage     = lazy(() => import("./features/research/ResearchPage"));
const StockDetailPage  = lazy(() => import("./features/research/StockDetailPage"));
const ScreenerPage     = lazy(() => import("./features/screener/ScreenerPage"));
const EventsPage       = lazy(() => import("./features/events/EventsPage"));
const MutualFundsPage  = lazy(() => import("./features/mutualFunds/MutualFundsPage"));
const StocksPage       = lazy(() => import("./features/stocks/StocksPage"));
const AssistantPage    = lazy(() => import("./features/assistant/AssistantPage"));
const SettingsPage     = lazy(() => import("./features/settings/SettingsPage"));

// ── Page loading skeleton ─────────────────────────────────────
function PageLoader() {
  return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="h-6 w-6 animate-spin text-accent-blue" />
    </div>
  );
}

export default function App() {
  const { user, loading } = useAuth();
  const { theme } = useUIStore();

  // Apply dark class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
      root.classList.remove("light");
    } else {
      root.classList.remove("dark");
      root.classList.add("light");
    }
  }, [theme]);

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center bg-surface-primary">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 rounded-button bg-accent-blue grid place-items-center">
            <Loader2 className="h-5 w-5 text-white animate-spin" />
          </div>
          <p className="text-text-secondary text-sm">Loading FolioNSE…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
          <Route path="*" element={<Navigate to="/auth" replace />} />
        </Routes>
        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              background: "#1A2236",
              color: "#F1F5F9",
              border: "1px solid #1E293B",
            },
          }}
        />
      </>
    );
  }

  return (
    <>
      <Layout>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/"               element={<DashboardPage />} />
            <Route path="/portfolio"      element={<PortfolioPage />} />
            <Route path="/pnl"            element={<PnLPage />} />
            <Route path="/watchlist"      element={<WatchlistPage />} />
            <Route path="/market"         element={<MarketPage />} />
            <Route path="/research"       element={<ResearchPage />} />
            <Route path="/research/:exchange/:symbol" element={<StockDetailPage />} />
            <Route path="/screener"       element={<ScreenerPage />} />
            <Route path="/events"         element={<EventsPage />} />
            <Route path="/mutual-funds"   element={<MutualFundsPage />} />
            <Route path="/stocks"         element={<StocksPage />} />
            <Route path="/assistant"      element={<AssistantPage />} />
            <Route path="/settings"       element={<SettingsPage />} />
            <Route path="*"               element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </Layout>
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: "#1A2236",
            color: "#F1F5F9",
            border: "1px solid #1E293B",
            borderRadius: "8px",
            fontSize: "14px",
          },
          success: { iconTheme: { primary: "#10B981", secondary: "#1A2236" } },
          error:   { iconTheme: { primary: "#EF4444", secondary: "#1A2236" } },
        }}
      />
    </>
  );
}
