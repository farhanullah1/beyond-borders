import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AuthShell, GOOGLE_ERRORS, GoogleButton } from "../components/AuthShell";
import { api, type User } from "../api/client";
import { PasswordInput } from "../components/PasswordInput";
import { passwordStrength } from "../lib/passwordStrength";

interface RegisterPageProps {
  onAuth: (user: User, completionPercent: number) => void;
}

export function RegisterPage({ onAuth }: RegisterPageProps) {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [params] = useSearchParams();
  const [google, setGoogle] = useState(false);
  useEffect(() => {
    api.authProviders().then((r) => setGoogle(r.google)).catch(() => setGoogle(false));
    const ge = params.get("google_error");
    if (ge) setError(GOOGLE_ERRORS[ge] ?? GOOGLE_ERRORS.failed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const strength = passwordStrength(password, [fullName, email]);
  const BAR = ["bg-red-500", "bg-red-500", "bg-amber-500", "bg-emerald-500", "bg-emerald-600"];
  const TEXT = ["text-red-700", "text-red-700", "text-amber-700", "text-emerald-700", "text-emerald-700"];

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!strength.meetsMinimum) {
      setError("Password must be at least 8 characters, with at least one letter and one number.");
      return;
    }
    setLoading(true);
    try {
      const res = await api.register({ full_name: fullName, email, password });
      onAuth(res.user, res.completion_percent);
      navigate("/profile");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Create your account" subtitle="Start your study-abroad journey with Beyond Borders.">
      {google && (
        <>
          <GoogleButton href="/api/auth/google" />
          <div className="my-5 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <span className="h-px flex-1 bg-slate-200" /> or sign up with email <span className="h-px flex-1 bg-slate-200" />
          </div>
        </>
      )}
      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="full_name" className="block text-sm font-medium text-slate-700 mb-1">
            Full Name
          </label>
          <input
            id="full_name"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Ali Khan"
            className="w-full min-h-[48px] px-4 py-3 text-base rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1">
            Email Address
          </label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full min-h-[48px] px-4 py-3 text-base rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label htmlFor="password" className="block text-sm font-medium text-slate-700 mb-1">
            Password
          </label>
          <PasswordInput
            id="password"
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Create a strong password"
            aria-describedby="password-hint password-strength"
            className="w-full min-h-[48px] px-4 py-3 text-base rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <p id="password-hint" className="mt-1 text-xs text-slate-500">
            At least 8 characters, with at least one letter and one number.
          </p>
          {password && (
            <div id="password-strength" className="mt-2" aria-live="polite">
              <div className="flex gap-1" aria-hidden="true">
                {[1, 2, 3, 4].map((i) => (
                  <span key={i} className={`h-1.5 flex-1 rounded-full ${strength.score >= i ? BAR[strength.score] : "bg-slate-200"}`} />
                ))}
              </div>
              <p className={`mt-1 text-xs font-semibold ${TEXT[strength.score]}`}>Password strength: {strength.label}</p>
              {strength.tips.length > 0 && (
                <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
                  {strength.tips.map((t) => (
                    <li key={t}>• {t}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-[52px] px-4 py-3 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white font-semibold text-base shadow-lg shadow-indigo-500/25 transition hover:brightness-110 disabled:opacity-50"
        >
          {loading ? "Creating account..." : "Sign Up"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        Already have an account?{" "}
        <Link to="/login" className="text-indigo-600 font-semibold hover:underline">
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}
