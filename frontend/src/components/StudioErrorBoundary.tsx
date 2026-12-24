import React from 'react';
import { AlertTriangle, Download, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class StudioErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected studio module error.',
    };
  }

  handleEmergencyBackup = () => {
    try {
      const raw = window.localStorage.getItem('dr_screenplay_studio_projects_v1');
      if (!raw) return;
      const blob = new Blob([raw], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `DrScreenplay_Emergency_Backup_${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Ignore storage access errors
    }
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#06080B] p-6 text-[#F2EFE9]">
        <div className="w-full max-w-md rounded-xl border border-[#E05A4F]/40 bg-[#0C0F14] p-6 space-y-4">
          <div className="flex items-center gap-2 font-hud text-xs uppercase tracking-wider text-[#E05A4F]">
            <AlertTriangle className="h-4 w-4" /> Studio Safety Cut
          </div>

          <h2 className="text-lg font-semibold">
            A module hit an unexpected snag — your script is safe.
          </h2>

          <p className="rounded-lg border border-[#1C222B] bg-[#06080B] p-3 font-hud text-[11px] text-[#8E98A8]">
            {this.state.errorMessage}
          </p>

          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={this.handleEmergencyBackup}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#FDB833]/50 bg-[#FDB833]/10 px-3.5 py-2 text-xs font-medium text-[#FDB833]"
            >
              <Download className="h-3.5 w-3.5" /> Rescue Script Backup
            </button>

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#E5A93B] px-4 py-2 text-xs font-semibold text-[#06080B]"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reload Studio
            </button>
          </div>
        </div>
      </div>
    );
  }
}
