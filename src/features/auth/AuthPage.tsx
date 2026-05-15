import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Wallet, Loader2 } from "lucide-react";
import { useAuth } from "../../lib/auth";

export default function AuthPage() {
  const { signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    if (mode === "signIn") {
      const { error } = await signIn(email, password);
      if (error) setError(error);
      else navigate("/");
    } else {
      const { error, needsConfirm } = await signUp(email, password);
      if (error) setError(error);
      else if (needsConfirm)
        setInfo(
          "Check your email for a confirmation link. After confirming, sign in here."
        );
      else navigate("/");
    }
    setBusy(false);
  };

  return (
    <div className="min-h-screen grid place-items-center bg-ink-50 dark:bg-ink-900 p-4">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-center gap-2.5 mb-6">
          <div className="h-10 w-10 rounded-lg bg-brand-600 text-white grid place-items-center">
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

        <div className="card p-6">
          <div className="flex items-center mb-4 border-b border-ink-100 dark:border-ink-700">
            <button
              type="button"
              onClick={() => {
                setMode("signIn");
                setError(null);
                setInfo(null);
              }}
              className={`flex-1 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                mode === "signIn"
                  ? "border-brand-600 text-brand-700 dark:text-brand-300"
                  : "border-transparent text-ink-500 dark:text-ink-400 hover:text-ink-800 dark:hover:text-ink-200"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signUp");
                setError(null);
                setInfo(null);
              }}
              className={`flex-1 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                mode === "signUp"
                  ? "border-brand-600 text-brand-700 dark:text-brand-300"
                  : "border-transparent text-ink-500 dark:text-ink-400 hover:text-ink-800 dark:hover:text-ink-200"
              }`}
            >
              Sign Up
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="label">Email</label>
              <input
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                autoFocus
              />
            </div>
            <div>
              <label className="label">Password</label>
              <input
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete={mode === "signIn" ? "current-password" : "new-password"}
                minLength={6}
              />
            </div>

            {error && (
              <div className="rounded-lg bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-200 text-sm p-3">
                {error}
              </div>
            )}
            {info && (
              <div className="rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-200 text-sm p-3">
                {info}
              </div>
            )}

            <button type="submit" className="btn-primary w-full" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "signIn" ? "Sign In" : "Create Account"}
            </button>
          </form>
        </div>

        <p className="mt-4 text-center text-xs text-ink-500 dark:text-ink-400">
          Your data is stored privately in your Supabase project. RLS scopes every
          row to your user id.
        </p>
      </div>
    </div>
  );
}
