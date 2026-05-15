import { useState, useRef, useEffect } from "react";
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  TrendingUp,
  PieChart,
  Settings,
  Sun,
  Moon,
  Wallet,
  LogOut,
  User as UserIcon,
} from "lucide-react";
import { useAuth } from "../lib/auth";

interface Props {
  theme: "light" | "dark";
  onToggleTheme: () => void;
  children: React.ReactNode;
}

const navItems = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/mutual-funds", label: "Mutual Funds", icon: PieChart },
  { to: "/stocks", label: "Stocks", icon: TrendingUp },
  { to: "/settings", label: "Settings", icon: Settings },
];

export default function Layout({ theme, onToggleTheme, children }: Props) {
  const { user, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menuOpen]);

  const emailInitial = user?.email?.[0]?.toUpperCase() ?? "?";

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-20 border-b border-ink-100 bg-white/80 backdrop-blur dark:border-ink-700 dark:bg-ink-900/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-brand-600 text-white grid place-items-center">
              <Wallet className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <div className="font-semibold text-ink-900 dark:text-ink-50">
                Portfolio Console
              </div>
              <div className="text-xs text-ink-500 dark:text-ink-300">
                Mutual Funds &amp; Stocks
              </div>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-1">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                className={({ isActive }) =>
                  [
                    "flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200"
                      : "text-ink-600 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-700",
                  ].join(" ")
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="btn-secondary !p-2"
              title={theme === "dark" ? "Switch to light" : "Switch to dark"}
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenuOpen((v) => !v)}
                className="h-9 w-9 rounded-full bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200 font-semibold grid place-items-center hover:ring-2 hover:ring-brand-200 dark:hover:ring-brand-800 transition-shadow"
                aria-label="Account menu"
                title={user?.email ?? "Account"}
              >
                {emailInitial}
              </button>
              {menuOpen && (
                <div className="absolute right-0 mt-2 w-60 card p-2 shadow-lg">
                  <div className="px-3 py-2 border-b border-ink-100 dark:border-ink-700 mb-1">
                    <div className="flex items-center gap-2">
                      <UserIcon className="h-4 w-4 text-ink-500 dark:text-ink-300" />
                      <span className="text-sm text-ink-700 dark:text-ink-200 truncate">
                        {user?.email}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      void signOut();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/30"
                  >
                    <LogOut className="h-4 w-4" /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <nav className="md:hidden border-t border-ink-100 dark:border-ink-700 overflow-x-auto">
          <div className="flex items-center gap-1 px-3 py-2">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                className={({ isActive }) =>
                  [
                    "flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap",
                    isActive
                      ? "bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200"
                      : "text-ink-600 dark:text-ink-300",
                  ].join(" ")
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </div>
        </nav>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {children}
      </main>

      <footer className="border-t border-ink-100 dark:border-ink-700 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 text-xs text-ink-500 dark:text-ink-400 flex items-center justify-between">
          <span>Portfolio Console · Data backed by Supabase</span>
          <span className="hidden sm:inline">v0.2.0</span>
        </div>
      </footer>
    </div>
  );
}
