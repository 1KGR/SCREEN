import { useEffect, useMemo, useState } from "react";
import { Command, Search, X } from "lucide-react";

export interface PaletteAction {
  id: string;
  label: string;
  group: string;
  shortcut?: string;
  onRun: () => void;
}

interface Props {
  open: boolean;
  onClose: () => void;
  actions: PaletteAction[];
}

export function CommandPalette({ open, onClose, actions }: Props) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q),
    );
  }, [actions, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 p-4 pt-20 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--accent-gold)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to any module, scene action, or toggle (Ctrl+K)..."
            className="min-w-0 flex-1 bg-transparent text-xs outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Command Palette"
            className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto p-2 text-xs">
          {filtered.length === 0 ? (
            <p className="px-3 py-6 text-center text-[var(--text-secondary)]">
              No matching commands found.
            </p>
          ) : (
            filtered.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  a.onRun();
                  onClose();
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left transition hover:bg-[var(--bg-pill)]"
              >
                <span className="inline-flex items-center gap-2">
                  <Command className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
                  <span className="font-medium">{a.label}</span>
                  <span className="rounded bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                    {a.group}
                  </span>
                </span>
                {a.shortcut && (
                  <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                    {a.shortcut}
                  </kbd>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
