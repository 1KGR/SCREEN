import type { ScriptBlockItem, SlateAnnotation } from "./slateMarksEngine";

export interface LiveMonitorPayload {
  projectTitle: string;
  draftLabel: string;
  updatedAt: number;
  blocks: ScriptBlockItem[];
  annotations: SlateAnnotation[];
  directorNotes: string;
  sketchDataUrl?: string;
}

export async function pushMonitorState(payload: LiveMonitorPayload): Promise<void> {
  if (typeof window !== "undefined") {
    window.localStorage.setItem("dr_screenplay_monitor_v1", JSON.stringify(payload));
  }
  try {
    await fetch("/api/monitor-state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    // Fallback already saved to localStorage for same-device tabs
  }
}

export async function fetchMonitorState(): Promise<LiveMonitorPayload | null> {
  try {
    const res = await fetch("/api/monitor-state", { cache: "no-store" });
    if (res.ok) return (await res.json()) as LiveMonitorPayload;
  } catch {
    // Fallback
  }
  if (typeof window !== "undefined") {
    const raw = window.localStorage.getItem("dr_screenplay_monitor_v1");
    if (raw) return JSON.parse(raw) as LiveMonitorPayload;
  }
  return null;
}
