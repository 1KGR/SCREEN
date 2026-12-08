import { useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface Props {
  pdfUrl: string;
  pageNumber: number;
  onNumPages?: (total: number) => void;
}

export function PdfPageViewer({ pdfUrl, pageNumber, onNumPages }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function renderPage() {
      try {
        setError("");
        const loadingTask = pdfjsLib.getDocument({ url: pdfUrl });
        const pdf = await loadingTask.promise;
        if (cancelled) return;
        onNumPages?.(pdf.numPages);
        const targetPage = Math.max(1, Math.min(pdf.numPages, pageNumber));
        const page = await pdf.getPage(targetPage);
        if (cancelled) return;

        const viewport = page.getViewport({ scale: 1.45 });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      } catch (err) {
        if (!cancelled) setError((err as Error).message || "Failed to render PDF page");
      }
    }
    renderPage();
    return () => {
      cancelled = true;
    };
  }, [pdfUrl, pageNumber, onNumPages]);

  if (error) {
    return (
      <div className="p-8 text-center text-xs text-red-500">
        {error}
      </div>
    );
  }

  return <canvas ref={canvasRef} className="block w-full h-auto bg-white" />;
}
