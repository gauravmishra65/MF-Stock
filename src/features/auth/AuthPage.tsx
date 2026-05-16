import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { TrendingUp, Loader2, Shield, ArrowLeft } from "lucide-react";
import { useAuth } from "../../lib/auth";

type Mode = "signIn" | "signUp" | "forgot";

export default function AuthPage() {
  const { signIn, signUp, resetPassword } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reset = () => { setError(null); setInfo(null); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    reset();

    if (mode === "forgot") {
      const { error } = await resetPassword(email);
      setBusy(false);
      if (error) setError(error);
      else setInfo("Password reset email sent! Check your inbox and follow the link.");
      return;
    }

    if (mode === "signIn") {
      const { error } = await signIn(email, password);
      if (error) setError(error);
      else navigate("/");
    } else {
      const { error, needsConfirm } = await signUp(email, password);
      if (error) setError(error);
      else if (needsConfirm)
        setInfo("Check your email for a confirmation link. After confirming, sign in here.");
      else navigate("/");
    }
    setBusy(false);
  };

  const switchMode = (m: Mode) => { setMode(m); reset(); };

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-primary p-4">
      {/* Background grid */}
      <div className="fixed inset-0 bg-grid-pattern opacity-5 bg-[size:24px_24px]" />

      <div className="relative w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="h-14 w-14 rounded-card bg-accent-blue/10 border border-accent-blue/20 grid place-items-center mx-auto mb-4">
            <TrendingUp className="h-7 w-7 text-accent-blue" />
          </div>
          <h1 className="text-2xl font-bold text-text-primary">FolioNSE</h1>
          <p className="text-text-tertiary text-sm mt-1">Professional NSE &amp; BSE Portfolio Tracker</p>
        </div>

        {/* Card */}
        <div className="card p-6 shadow-elevated">
          {mode === "forgot" ? (
            <>
              {/* Back button */}
              <button
                type="button"
                onClick={() => switchMode("signIn")}
                className="flex items-center gap-1.5 text-sm text-text-secondary hover:text-text-primary mb-5 transition-colors"
              >
                <ArrowLeft className="h-4 w-4" /> Back to Sign In
              </button>

              <h2 className="font-semibold text-text-primary mb-1">Reset Password</h2>
              <p className="text-sm text-text-secondary mb-5">
                Enter your email address and we'll send you a reset link.
              </p>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="label">Email Address</label>
                  <input
                    type="email"
                    className="input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    autoFocus
                    placeholder="you@example.com"
                  />
                </div>

                {error && (
                  <div className="rounded-button bg-loss-bg border border-loss/20 text-loss text-sm p-3">
                    {error}
                  </div>
                )}
                {info && (
                  <div className="rounded-button bg-profit-bg border border-profit/20 text-profit text-sm p-3">
                    {info}
                  </div>
                )}

                <button type="submit" className="btn-primary w-full py-2.5" disabled={busy}>
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  Send Reset Link
                </button>
              </form>
            </>
          ) : (
            <>
              {/* Tab switcher */}
              <div className="flex mb-5 border-b border-surface-border">
                <button
                  type="button"
                  onClick={() => switchMode("signIn")}
                  className={`flex-1 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                    mode === "signIn"
                      ? "border-accent-blue text-accent-blue"
                      : "border-transparent text-text-secondary hover:text-text-primary"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode("signUp")}
                  className={`flex-1 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                    mode === "signUp"
                      ? "border-accent-blue text-accent-blue"
                      : "border-transparent text-text-secondary hover:text-text-primary"
                  }`}
                >
                  Create Account
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="label">Email Address</label>
                  <input
                    type="email"
                    className="input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    autoFocus
                    placeholder="you@example.com"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="label !mb-0">Password</label>
                    {mode === "signIn" && (
                      <button
                        type="button"
                        onClick={() => switchMode("forgot")}
                        className="text-xs text-accent-blue hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    className="input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete={mode === "signIn" ? "current-password" : "new-password"}
                    minLength={6}
                    placeholder="Min. 6 characters"
                  />
                </div>

                {error && (
                  <div className="rounded-button bg-loss-bg border border-loss/20 text-loss text-sm p-3">
                    {error}
                  </div>
                )}
                {info && (
                  <div className="rounded-button bg-profit-bg border border-profit/20 text-profit text-sm p-3">
                    {info}
                  </div>
                )}

                <button type="submit" className="btn-primary w-full py-2.5" disabled={busy}>
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {mode === "signIn" ? "Sign In to Dashboard" : "Create Account"}
                </button>
              </form>
            </>
          )}
        </div>

        {/* Trust badge */}
        <div className="mt-4 flex items-center justify-center gap-2 text-xs text-text-tertiary">
          <Shield className="h-3.5 w-3.5" />
          Your data is secured with Row Level Security — only you can access it.
        </div>

        <p className="disclaimer text-center mt-4">
          For informational purposes only. Not financial advice. Consult a SEBI-registered advisor.
        </p>
      </div>
    </div>
  );
}
