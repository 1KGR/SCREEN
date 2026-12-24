import React, { useState } from "react";
import { Check, User, X } from "lucide-react";
import {
  isGoogleOAuthConfigured,
  type WriterLanguage,
  type WriterProfile,
  type WriterRole,
} from "../studio/writerProfileStore";

const ROLES: WriterRole[] = [
  "Screenwriter",
  "Writer-Director",
  "Director",
  "Story Editor",
  "Producer",
  "Student Writer",
];

const LANGUAGES: WriterLanguage[] = ["English", "Tamil", "Tanglish"];

interface WriterProfileModalProps {
  open: boolean;
  profile: WriterProfile;
  cloudConnected?: boolean;
  onSignOutCloud?: () => void;
  onSave: (patch: Partial<WriterProfile>) => void;
  onClose: () => void;
}

export const WriterProfileModal: React.FC<WriterProfileModalProps> = ({
  open,
  profile,
  cloudConnected = false,
  onSignOutCloud,
  onSave,
  onClose,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [role, setRole] = useState<WriterRole>(profile.role);
  const [preferredLanguage, setPreferredLanguage] = useState<WriterLanguage>(
    profile.preferredLanguage,
  );
  const [dailyWordGoal, setDailyWordGoal] = useState(profile.dailyWordGoal);
  const [googleHint, setGoogleHint] = useState("");
  const googleReady = isGoogleOAuthConfigured();

  React.useEffect(() => {
    if (!open) return;
    setDisplayName(profile.displayName);
    setRole(profile.role);
    setPreferredLanguage(profile.preferredLanguage);
    setDailyWordGoal(profile.dailyWordGoal);
    setGoogleHint("");
  }, [open, profile]);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      displayName: displayName.trim(),
      role,
      preferredLanguage,
      dailyWordGoal: Math.max(100, Math.min(10000, Number(dailyWordGoal) || 500)),
    });
    onClose();
  };

  const handleGoogleClick = () => {
    if (googleReady) {
      const env = import.meta.env as Record<string, string | undefined>;
      const base = (env.VITE_SUPABASE_URL ?? "").replace(/\/$/, "");
      const redirectTo = encodeURIComponent(window.location.origin);
      window.location.href = `${base}/auth/v1/authorize?provider=google&redirect_to=${redirectTo}`;
      return;
    }
    setGoogleHint(
      "Google OAuth isn't connected yet in this local build. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable live Google Sign-In — your local writer profile saves immediately below.",
    );
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-[#2C2C2E] bg-[#161618] p-6 text-[#F5F5F7] space-y-5"
      >
        <div className="flex items-center justify-between border-b border-[#2C2C2E] pb-3">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-[#FDB833]" />
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#FDB833]">
                Writer Profile
              </p>
              <h3 className="text-sm font-semibold">Personalize Your Studio</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile modal"
            className="text-[#A1A1AA] hover:text-[#F5F5F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Google Sign-In (Honest OAuth wiring) */}
        <div className="space-y-2">
          {cloudConnected ? (
            <div className="flex items-center justify-between rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 text-xs">
              <span className="font-mono text-[10.5px] text-[#34D399]">
                ● Google Cloud Connected
              </span>
              {onSignOutCloud && (
                <button
                  type="button"
                  onClick={onSignOutCloud}
                  className="rounded border border-[#2C2C2E] px-2 py-0.5 text-[10px] text-[#A1A1AA] hover:border-[#FF453A] hover:text-[#FF453A]"
                >
                  Sign Out
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={handleGoogleClick}
              className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-4 py-2.5 text-xs font-medium text-[#F5F5F7] transition hover:border-[#FDB833]"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.33-2.04 3.04l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.42-.19-2.09H12z"
                />
                <path
                  fill="#34A853"
                  d="M12 22c2.7 0 4.96-.9 6.62-2.43l-3.3-2.56c-.9.61-2.05.97-3.32.97-2.55 0-4.72-1.72-5.49-4.04H3.1v2.64C4.75 19.86 8.11 22 12 22z"
                />
                <path
                  fill="#FBBC05"
                  d="M6.51 13.94A5.99 5.99 0 0 1 6.2 12c0-.67.12-1.33.31-1.94V7.42H3.1A10 10 0 0 0 2 12c0 1.61.39 3.14 1.1 4.58l3.41-2.64z"
                />
                <path
                  fill="#4285F4"
                  d="M12 6.02c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.95 3.02 14.7 2 12 2 8.11 2 4.75 4.14 3.1 7.42l3.41 2.64C7.28 7.74 9.45 6.02 12 6.02z"
                />
              </svg>
              {googleReady ? "Continue with Google" : "Sign in with Google (Setup Required)"}
            </button>
          )}
          {googleHint && (
            <p className="rounded-md border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 text-[11px] leading-relaxed text-[#A1A1AA]">
              {googleHint}
            </p>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-3.5 text-xs">
          <div className="space-y-1">
            <label className="text-[#A1A1AA]">Your Name (Shown in Daily Greeting)</label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Guru"
              className="w-full rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 text-xs text-[#F5F5F7] outline-none focus:border-[#FDB833]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[#A1A1AA]">Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as WriterRole)}
                className="w-full rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-2.5 py-2 text-xs text-[#F5F5F7] outline-none focus:border-[#FDB833]"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[#A1A1AA]">Writing Language</label>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as WriterLanguage)}
                className="w-full rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-2.5 py-2 text-xs text-[#F5F5F7] outline-none focus:border-[#FDB833]"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[#A1A1AA]">Daily Word Target</label>
            <input
              type="number"
              min={100}
              max={10000}
              step={50}
              value={dailyWordGoal}
              onChange={(e) => setDailyWordGoal(Number(e.target.value))}
              className="w-full rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 font-mono text-xs text-[#F5F5F7] outline-none focus:border-[#FDB833]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#2C2C2E] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[#2C2C2E] px-3.5 py-2 text-xs text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#FDB833] px-4 py-2 text-xs font-semibold text-[#0A0A0A] hover:brightness-110"
            >
              <Check className="h-3.5 w-3.5" /> Save Profile
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
