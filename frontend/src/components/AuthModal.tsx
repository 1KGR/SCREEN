import { useState } from "react";
import { UserCheck, X } from "lucide-react";
import { api, type AuthUser } from "../lib/api";
import { isGoogleOAuthConfigured } from "../studio/writerProfileStore";

interface Props {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthModal({ open, onClose, onAuthenticated }: Props) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("Writer / Director");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const res =
        mode === "register"
          ? await api.authRegister({ name, email, password, role })
          : await api.authLogin({ email, password });
      localStorage.setItem("drscreenplay_token", res.token);
      localStorage.setItem("drscreenplay_user", JSON.stringify(res.user));
      onAuthenticated(res.user);
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="inline-flex items-center gap-2 text-base font-bold">
            <UserCheck className="h-4 w-4 text-[var(--accent-amber)]" />
            {mode === "login" ? "Sign In to Dr.Screenplay" : "Create Dr.Screenplay Account"}
          </h3>
          <button type="button" onClick={onClose} aria-label="Close auth modal">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-1.5 rounded-lg bg-[var(--bg-canvas)] p-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setErr("");
            }}
            className={`flex-1 rounded-md py-1.5 font-medium ${mode === "login" ? "pc-btn-primary" : "text-[var(--text-muted)]"}`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setErr("");
            }}
            className={`flex-1 rounded-md py-1.5 font-medium ${mode === "register" ? "pc-btn-primary" : "text-[var(--text-muted)]"}`}
          >
            Create Account
          </button>
        </div>

        {err && <p className="rounded bg-red-500/15 px-3 py-2 text-xs text-red-300">{err}</p>}

        {mode === "register" && (
          <>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your Name (e.g. Karthik)"
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            >
              <option value="Writer / Director">Writer / Director</option>
              <option value="First-Time Screenwriter">First-Time Screenwriter</option>
              <option value="Cinematographer / DP">Cinematographer / DP</option>
              <option value="Script Supervisor / AD">Script Supervisor / AD</option>
              <option value="Producer">Producer</option>
            </select>
          </>
        )}

        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email address"
          className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
        />
        <input
          required
          type="password"
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password (min 6 characters)"
          className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
        />

        <button type="submit" disabled={busy} className="pc-btn-primary w-full rounded-lg py-2 text-xs font-semibold">
          {busy ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
        </button>

        <div className="flex items-center gap-2 py-0.5 text-[10px] uppercase tracking-wider text-[#71717A]">
          <span className="h-px flex-1 bg-[#2C2C2E]" />
          <span>or</span>
          <span className="h-px flex-1 bg-[#2C2C2E]" />
        </div>

        <button
          type="button"
          onClick={() => {
            if (!isGoogleOAuthConfigured()) {
              setErr("Google OAuth isn't configured yet in this build (see DEPLOY.md).");
              return;
            }
            const env = import.meta.env as Record<string, string | undefined>;
            const base = env.VITE_SUPABASE_URL?.trim().replace(/\/$/, "");
            if (!base) {
              setErr("Missing VITE_SUPABASE_URL in environment.");
              return;
            }
            const redirectTo = encodeURIComponent(window.location.origin);
            window.location.href = `${base}/auth/v1/authorize?provider=google&redirect_to=${redirectTo}`;
          }}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] py-2 text-xs font-semibold text-[#F5F5F7] transition hover:border-[#FDB833]"
        >
          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-white text-[10px] font-bold text-[#0A0A0A]">
            G
          </span>
          {isGoogleOAuthConfigured() ? "Continue with Google" : "Continue with Google (Setup Required)"}
        </button>
      </form>
    </div>
  );
}
