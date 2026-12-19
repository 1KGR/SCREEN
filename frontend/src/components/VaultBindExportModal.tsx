import React, { useState } from 'react';
import { Printer, ShieldAlert, X } from 'lucide-react';
import type { DraftBlock } from '../studio/scriptCraftEngine';
import { buildVaultBindHtml, type PaperStock } from '../studio/vaultBindEngine';

interface VaultBindExportModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  writer: string;
  director: string;
  logline: string;
  blocks: DraftBlock[];
}

const STOCKS: Array<{ id: PaperStock; name: string; swatch: string }> = [
  { id: 'white', name: 'Studio White', swatch: '#FFFFFF' },
  { id: 'blue', name: 'Revision Blue', swatch: '#93C5FD' },
  { id: 'pink', name: 'Revision Pink', swatch: '#F9A8D4' },
  { id: 'nolan-red', name: 'Nolan Red (Anti-Leak)', swatch: '#991B1B' },
];

export const VaultBindExportModal: React.FC<VaultBindExportModalProps> = ({
  open,
  onClose,
  title,
  writer,
  director,
  logline,
  blocks,
}) => {
  const [paperStock, setPaperStock] = useState<PaperStock>('white');
  const [watermarkRecipient, setWatermarkRecipient] = useState('');
  const [synopsis, setSynopsis] = useState('');

  if (!open) return null;

  const handleCompilePrint = () => {
    const html = buildVaultBindHtml({
      title,
      director,
      writer,
      productionBanner: 'KATHAI KURAL PRODUCTIONS',
      logline,
      synopsis,
      treatmentSummary: '',
      blocks,
      paperStock,
      watermarkRecipient,
    });
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
      window.setTimeout(() => win.print(), 300);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl border border-[#1C222B] bg-[#0C0F14] p-6 text-[#F2EFE9] space-y-5"
      >
        <div className="flex items-center justify-between border-b border-[#1C222B] pb-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#E5A93B]">
              VaultBind · 6-Part Bound Script
            </p>
            <h3 className="mt-1 text-base font-semibold">{title}</h3>
          </div>
          <button type="button" onClick={onClose} className="text-[#8E98A8] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Paper Stock Selector */}
        <div className="space-y-2">
          <label className="text-xs text-[#8E98A8]">Select Studio Paper Stock</label>
          <div className="grid grid-cols-2 gap-2">
            {STOCKS.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setPaperStock(st.id)}
                className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs ${
                  paperStock === st.id
                    ? 'border-[#E5A93B] bg-[#E5A93B]/10 text-[#F2EFE9]'
                    : 'border-[#1C222B] bg-[#06080B] text-[#8E98A8]'
                }`}
              >
                <span
                  style={{ backgroundColor: st.swatch }}
                  className="h-3.5 w-3.5 rounded-sm border border-white/20"
                />
                <span>{st.name}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Anti-Leak Watermark */}
        <div className="space-y-1.5">
          <label className="flex items-center gap-1.5 text-xs text-[#8E98A8]">
            <ShieldAlert className="h-3.5 w-3.5 text-[#E05A4F]" />
            Anti-Leak Diagonal Watermark (Optional)
          </label>
          <input
            value={watermarkRecipient}
            onChange={(e) => setWatermarkRecipient(e.target.value)}
            placeholder="e.g. CONFIDENTIAL · ACTOR COPY"
            className="w-full rounded-lg border border-[#1C222B] bg-[#06080B] px-3 py-2 text-xs outline-none focus:border-[#E5A93B]"
          />
        </div>

        {/* Optional Synopsis */}
        <div className="space-y-1.5">
          <label className="text-xs text-[#8E98A8]">Synopsis (Part 02)</label>
          <textarea
            rows={3}
            value={synopsis}
            onChange={(e) => setSynopsis(e.target.value)}
            placeholder="Short 1-paragraph synopsis for the bound script..."
            className="w-full rounded-lg border border-[#1C222B] bg-[#06080B] p-2.5 text-xs outline-none focus:border-[#E5A93B]"
          />
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#1C222B] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#1C222B] px-4 py-2 text-xs text-[#8E98A8]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleCompilePrint}
            className="inline-flex items-center gap-2 rounded-md bg-[#E5A93B] px-4 py-2 text-xs font-semibold text-[#06080B] hover:brightness-110"
          >
            <Printer className="h-3.5 w-3.5" />
            Compile 6-Part Bound PDF
          </button>
        </div>
      </div>
    </div>
  );
};
