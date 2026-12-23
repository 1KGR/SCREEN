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
