export type WriterRole =
  | "Screenwriter"
  | "Director"
  | "Writer-Director"
  | "Story Editor"
  | "Producer"
  | "Student Writer";

export type WriterLanguage = "English" | "Tamil" | "Tanglish";

export interface WriterProfile {
  displayName: string;
  role: WriterRole;
  preferredLanguage: WriterLanguage;
  dailyWordGoal: number;
  email?: string;
  authProvider: "local" | "google";
  updatedAt: number;
}

const PROFILE_STORAGE_KEY = "dr_screenplay_writer_profile_v1";

export const DEFAULT_WRITER_PROFILE: WriterProfile = {
  displayName: "",
  role: "Writer-Director",
  preferredLanguage: "Tanglish",
  dailyWordGoal: 500,
  authProvider: "local",
  updatedAt: 0,
};

export function loadWriterProfile(): WriterProfile {
  if (typeof window === "undefined") return DEFAULT_WRITER_PROFILE;
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return DEFAULT_WRITER_PROFILE;
    const parsed = JSON.parse(raw) as Partial<WriterProfile>;
    return {
      ...DEFAULT_WRITER_PROFILE,
      ...parsed,
      dailyWordGoal:
        typeof parsed.dailyWordGoal === "number" && parsed.dailyWordGoal >= 100
          ? Math.min(10000, Math.round(parsed.dailyWordGoal))
          : 500,
    };
  } catch {
    return DEFAULT_WRITER_PROFILE;
  }
}

export function saveWriterProfile(patch: Partial<WriterProfile>): WriterProfile {
  const next: WriterProfile = {
    ...loadWriterProfile(),
    ...patch,
    updatedAt: Date.now(),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function isGoogleOAuthConfigured(): boolean {
  const env = import.meta.env as Record<string, string | undefined>;
  return Boolean(env?.VITE_SUPABASE_URL?.trim() && env?.VITE_SUPABASE_ANON_KEY?.trim());
}

/**
 * Authentic daily screenwriting craft reminders — rotates strictly by calendar day.
 */
const DAILY_WRITER_QUOTES: Array<{ quote: string; craftNote: string }> = [
  {
    quote: "Enter the scene as late as possible. Leave as early as possible.",
    craftNote: "Scene Economy · Classic Cinema Rule",
  },
  {
    quote: "If the camera cannot see it and the mic cannot hear it, rewrite it as behavior.",
    craftNote: "Show, Don't Tell · Visual Writing",
  },
  {
    quote: "Dialogue is the last resort after silence, look, and physical action fail.",
    craftNote: "Subtext · Theatrical Discipline",
  },
  {
    quote: "A scene without conflict or a turn is just information wearing costumes.",
    craftNote: "Dramatic Tension · Beat Check",
  },
  {
    quote: "Great intervals flip the question the audience thought the movie was asking.",
    craftNote: "Midpoint Reversal · Feature Structure",
  },
  {
    quote: "Characters reveal who they are under pressure, never in comfortable speeches.",
    craftNote: "Character Arc · Stakes First",
  },
  {
    quote: "First draft is for discovering the story. Second draft is for making it look effortless.",
    craftNote: "Rewriting · Writer's Discipline",
  },
  {
    quote: "White space on the page is pacing on the screen. Trim every heavy action block.",
    craftNote: "Page Readability · Producer Standard",
  },
];

export interface DailyGreeting {
  salutation: string;
  headline: string;
  quote: string;
  craftNote: string;
  dayPart: "morning" | "afternoon" | "evening" | "night";
}

export function getDailyWriterGreeting(name?: string, now = new Date()): DailyGreeting {
  const hour = now.getHours();
  const safeName = name?.trim() || "Writer";

  let dayPart: DailyGreeting["dayPart"] = "morning";
  let salutation = "Good morning";
  if (hour >= 5 && hour < 12) {
    dayPart = "morning";
    salutation = "Good morning";
  } else if (hour >= 12 && hour < 17) {
    dayPart = "afternoon";
    salutation = "Good afternoon";
  } else if (hour >= 17 && hour < 21) {
    dayPart = "evening";
    salutation = "Good evening";
  } else {
    dayPart = "night";
    salutation = "Late-night draft";
  }

  const startOfYear = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / 86_400_000);
  const picked = DAILY_WRITER_QUOTES[Math.abs(dayOfYear) % DAILY_WRITER_QUOTES.length];

  const headline =
    dayPart === "night"
      ? `${salutation}, ${safeName}.`
      : `${salutation}, ${safeName}.`;

  return {
    salutation,
    headline,
    quote: picked.quote,
    craftNote: picked.craftNote,
    dayPart,
  };
}
