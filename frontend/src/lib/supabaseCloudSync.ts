/**
 * Lightweight zero-dependency Supabase REST helper for Dr.Screenplay.
 * Uses only VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY and the signed-in
 * user's OAuth access token (respects strict Row-Level Security on every call).
 */

export interface CloudScriptRecord {
  id?: string;
  user_id: string;
  title: string;
  logline: string;
  director: string;
  cinema_style: string;
  language: string;
  fountain_text: string;
  revision_color: string;
  version_number: number;
  updated_at?: string;
}

export interface CloudProfileRecord {
  id: string;
  display_name: string;
  role: string;
  preferred_language: string;
  daily_word_goal: number;
  updated_at?: string;
}

export interface SupabaseCloudUser {
  id: string;
  email: string;
  fullName: string;
}

function getSupabaseEnv(): { url: string; anonKey: string } | null {
  const env = import.meta.env as Record<string, string | undefined>;
  const url = env?.VITE_SUPABASE_URL?.trim().replace(/\/$/, "");
  const anonKey = env?.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export function isCloudSyncConfigured(): boolean {
  return Boolean(getSupabaseEnv());
}

/**
 * Extracts Supabase OAuth access_token returned in URL hash after Google Sign-In
 * and persists it cleanly in localStorage while cleaning the URL bar.
 */
export function captureSupabaseOAuthSession(): {
  accessToken: string;
  refreshToken?: string;
} | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash;
  if (hash && hash.includes("access_token=")) {
    const params = new URLSearchParams(hash.slice(1));
    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token") ?? undefined;
    if (accessToken) {
      window.localStorage.setItem("dr_screenplay_sb_access", accessToken);
      if (refreshToken) window.localStorage.setItem("dr_screenplay_sb_refresh", refreshToken);
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      return { accessToken, refreshToken };
    }
  }
  const existing = window.localStorage.getItem("dr_screenplay_sb_access");
  return existing ? { accessToken: existing } : null;
}

export function signOutSupabaseSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem("dr_screenplay_sb_access");
  window.localStorage.removeItem("dr_screenplay_sb_refresh");
}

function authHeaders(anonKey: string, accessToken: string): HeadersInit {
  return {
    apikey: anonKey,
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };
}

export async function getSupabaseUser(accessToken: string): Promise<SupabaseCloudUser | null> {
  const env = getSupabaseEnv();
  if (!env || !accessToken) return null;
  try {
    const res = await fetch(`${env.url}/auth/v1/user`, {
      headers: {
        apikey: env.anonKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) signOutSupabaseSession();
      return null;
    }
    const data = (await res.json()) as {
      id?: string;
      email?: string;
      user_metadata?: { full_name?: string; name?: string };
    };
    if (!data.id) return null;
    const email = data.email ?? "";
    const fullName =
      data.user_metadata?.full_name ||
      data.user_metadata?.name ||
      (email ? email.split("@")[0] : "");
    return { id: data.id, email, fullName };
  } catch {
    return null;
  }
}

export async function fetchCloudProfile(
  accessToken: string,
  userId: string,
): Promise<CloudProfileRecord | null> {
  const env = getSupabaseEnv();
  if (!env) return null;
  try {
    const res = await fetch(
      `${env.url}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=*&limit=1`,
      { headers: authHeaders(env.anonKey, accessToken) },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as CloudProfileRecord[];
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function upsertCloudProfile(
  accessToken: string,
  profile: CloudProfileRecord,
): Promise<boolean> {
  const env = getSupabaseEnv();
  if (!env) return false;
  const res = await fetch(`${env.url}/rest/v1/profiles`, {
    method: "POST",
    headers: {
      ...authHeaders(env.anonKey, accessToken),
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({ ...profile, updated_at: new Date().toISOString() }),
  });
  return res.ok;
}

export async function listCloudScripts(accessToken: string): Promise<CloudScriptRecord[]> {
  const env = getSupabaseEnv();
  if (!env) return [];
  const res = await fetch(
    `${env.url}/rest/v1/scripts?select=*&order=updated_at.desc`,
    { headers: authHeaders(env.anonKey, accessToken) },
  );
  if (!res.ok) return [];
  return (await res.json()) as CloudScriptRecord[];
}

export async function upsertCloudScript(
  accessToken: string,
  script: CloudScriptRecord,
): Promise<boolean> {
  const env = getSupabaseEnv();
  if (!env) return false;
  const res = await fetch(`${env.url}/rest/v1/scripts`, {
    method: "POST",
    headers: {
      ...authHeaders(env.anonKey, accessToken),
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({ ...script, updated_at: new Date().toISOString() }),
  });
  return res.ok;
}

const CLOUD_SCRIPT_ID_MAP_KEY = "dr_screenplay_cloud_script_ids";

export async function syncProjectScriptToCloud(
  accessToken: string,
  userId: string,
  project: {
    localProjectId: number;
    title: string;
    logline: string;
    director: string;
    cinemaStyle: string;
    language: string;
    fountainText: string;
    revisionColor: string;
    versionNumber: number;
  },
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const rawMap = window.localStorage.getItem(CLOUD_SCRIPT_ID_MAP_KEY);
    const idMap = rawMap ? (JSON.parse(rawMap) as Record<string, string>) : {};
    const key = String(project.localProjectId);
    let cloudId = idMap[key];
    if (!cloudId) {
      cloudId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${userId.slice(0, 8)}-${key.padStart(4, "0")}-4000-8000-${Date.now().toString(16).slice(-12).padStart(12, "0")}`;
      idMap[key] = cloudId;
      window.localStorage.setItem(CLOUD_SCRIPT_ID_MAP_KEY, JSON.stringify(idMap));
    }
    return await upsertCloudScript(accessToken, {
      id: cloudId,
      user_id: userId,
      title: project.title || "UNTITLED SCREENPLAY",
      logline: project.logline || "",
      director: project.director || "",
      cinema_style: project.cinemaStyle || "Drama",
      language: project.language || "Tanglish",
      fountain_text: project.fountainText || "",
      revision_color: project.revisionColor || "White",
      version_number: project.versionNumber || 1,
    });
  } catch {
    return false;
  }
}
