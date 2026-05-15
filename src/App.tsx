import { useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Loader2 } from "lucide-react";
import Layout from "./components/Layout";
import AuthPage from "./features/auth/AuthPage";
import DashboardPage from "./features/dashboard/DashboardPage";
import MutualFundsPage from "./features/mutualFunds/MutualFundsPage";
import StocksPage from "./features/stocks/StocksPage";
import SettingsPage from "./features/settings/SettingsPage";
import { useAuth } from "./lib/auth";
import { useLocalStorage } from "./lib/storage";
import type { Currency } from "./types";
import { useFunds, useStocks } from "./lib/dataHooks";

export default function App() {
  const { user, loading } = useAuth();
  const [theme, setTheme] = useLocalStorage<"light" | "dark">("ui.theme", "light");
  const [currency, setCurrency] = useLocalStorage<Currency>("ui.currency", "INR");

  // Sync dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
  }, [theme]);

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center bg-ink-50 dark:bg-ink-900">
        <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/auth" element={<AuthPage />} />
        <Route path="*" element={<Navigate to="/auth" replace />} />
      </Routes>
    );
  }

  return (
    <AuthenticatedApp
      theme={theme}
      onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
      currency={currency}
      setCurrency={setCurrency}
    />
  );
}

interface AuthedProps {
  theme: "light" | "dark";
  onToggleTheme: () => void;
  currency: Currency;
  setCurrency: (c: Currency) => void;
}

function AuthenticatedApp({ theme, onToggleTheme, currency, setCurrency }: AuthedProps) {
  const fundsHook = useFunds();
  const stocksHook = useStocks();

  return (
    <Layout theme={theme} onToggleTheme={onToggleTheme}>
      <Routes>
        <Route
          path="/"
          element={
            <DashboardPage
              funds={fundsHook.funds}
              stocks={stocksHook.stocks}
              currency={currency}
              loading={fundsHook.loading || stocksHook.loading}
            />
          }
        />
        <Route
          path="/mutual-funds"
          element={<MutualFundsPage funds={fundsHook} currency={currency} />}
        />
        <Route
          path="/stocks"
          element={<StocksPage stocks={stocksHook} currency={currency} />}
        />
        <Route
          path="/settings"
          element={
            <SettingsPage currency={currency} setCurrency={setCurrency} />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
