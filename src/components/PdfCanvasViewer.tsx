import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileWarning,
  Loader2,
  ZoomIn,
  ZoomOut,
  Layers,
  FileText,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfCanvasViewerProps {
  /** A blob URL, data URL (application/pdf or image/*), or CORS-accessible HTTPS URL */
  src: string;
  /** Optional raw Blob for zero-fetch instant decoding */
  blob?: Blob;
  title?: string;
  className?: string;
  heightClass?: string;
  onDownload?: () => Promise<Blob | void> | Blob | void;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binary = atob(base64.replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const SinglePageCanvas: React.FC<{
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  scale: number;
}> = ({ pdfDoc, pageNumber, scale }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rendering, setRendering] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    const renderPage = async () => {
      setRendering(true);
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const baseViewport = page.getViewport({ scale });
        const outputViewport = page.getViewport({ scale: scale * dpr });

        canvas.width = Math.floor(outputViewport.width);
        canvas.height = Math.floor(outputViewport.height);
        canvas.style.width = `${Math.floor(baseViewport.width)}px`;
        canvas.style.height = `${Math.floor(baseViewport.height)}px`;

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        renderTask = page.render({
          canvas,
          canvasContext: ctx,
          viewport: outputViewport,
        });
        await renderTask.promise;
      } catch (err) {
        if (err && typeof err === 'object' && 'name' in err && (err as { name: string }).name === 'RenderingCancelledException') {
          return;
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, scale]);

  return (
    <div className="relative bg-white shadow-md border border-zinc-200 rounded-md overflow-hidden mx-auto">
      {rendering && (
        <div className="absolute inset-0 bg-white/70 flex items-center justify-center z-10">
          <Loader2 className="w-5 h-5 animate-spin text-[#4C1D95]" />
        </div>
      )}
      <canvas ref={canvasRef} className="block max-w-full h-auto" />
    </div>
  );
};

export const PdfCanvasViewer: React.FC<PdfCanvasViewerProps> = ({
  src,
  blob,
  title = 'PDF Document',
  className = '',
  heightClass = 'h-[70vh]',
  onDownload,
}) => {
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [viewAll, setViewAll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [containerWidth, setContainerWidth] = useState(820);
  const [fitScale, setFitScale] = useState(1.25);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const isImageData = src.startsWith('data:image/');

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 120) setContainerWidth(w - 32);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (isImageData) {
      setLoading(false);
      setErrorMsg(null);
      return;
    }

    let cancelled = false;
    let activeTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    const load = async () => {
      setLoading(true);
      setErrorMsg(null);
      setPdfDoc(null);
      setNumPages(0);
      setPageNumber(1);

      try {
        let bytes: Uint8Array;
        if (blob) {
          bytes = new Uint8Array(await blob.arrayBuffer());
        } else if (src.startsWith('data:')) {
          bytes = dataUrlToUint8Array(src);
        } else {
          const resp = await fetch(src);
          if (!resp.ok) {
            throw new Error(`HTTP ${resp.status}`);
          }
          bytes = new Uint8Array(await resp.arrayBuffer());
        }

        if (cancelled) return;

        activeTask = pdfjsLib.getDocument({ data: bytes });
        const doc = await activeTask.promise;
        if (cancelled) {
          return;
        }
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setViewAll(doc.numPages <= 6);

        const firstPage = await doc.getPage(1);
        const vp = firstPage.getViewport({ scale: 1 });
        const idealScale = Math.min(2, Math.max(0.55, containerWidth / vp.width));
        if (!cancelled) setFitScale(idealScale);
      } catch {
        if (!cancelled) {
          setErrorMsg('Could not render inline preview for this file. Use Download PDF below to view it directly.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
      activeTask?.destroy().catch(() => null);
    };
  }, [src, blob, isImageData]);

  // Keep fit scale responsive when container resizes
  useEffect(() => {
    if (!pdfDoc) return;
    let cancelled = false;
    pdfDoc
      .getPage(1)
      .then((page) => {
        if (cancelled) return;
        const vp = page.getViewport({ scale: 1 });
        setFitScale(Math.min(2, Math.max(0.55, containerWidth / vp.width)));
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, containerWidth]);

  if (isImageData) {
    return (
      <div className={`rounded-lg border border-zinc-200 bg-zinc-100 p-4 overflow-auto flex items-center justify-center ${heightClass} ${className}`}>
        <img src={src} alt={title} className="max-w-full max-h-full object-contain rounded shadow-sm bg-white" />
      </div>
    );
  }

  const effectiveScale = fitScale * zoom;

  return (
    <div className={`flex flex-col rounded-lg border border-zinc-200 bg-zinc-100 overflow-hidden ${heightClass} ${className}`}>
      {/* Viewer Toolbar */}
      <div className="bg-white border-b border-zinc-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={viewAll || pageNumber <= 1}
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            className="p-1 rounded border border-zinc-200 hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
            title="Previous page"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-mono font-semibold text-zinc-700 px-1.5 tabular-nums">
            {numPages > 0 ? (viewAll ? `${numPages} page${numPages > 1 ? 's' : ''}` : `Page ${pageNumber} / ${numPages}`) : '—'}
          </span>
          <button
            type="button"
            disabled={viewAll || pageNumber >= numPages}
            onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
            className="p-1 rounded border border-zinc-200 hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
            title="Next page"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          {numPages > 1 && (
            <button
              type="button"
              onClick={() => setViewAll((v) => !v)}
              className="ml-1 inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-200 hover:bg-zinc-50 font-medium text-zinc-700 cursor-pointer"
              title={viewAll ? 'Switch to single page' : 'Show all pages'}
            >
              {viewAll ? <FileText className="w-3.5 h-3.5" /> : <Layers className="w-3.5 h-3.5" />}
              {viewAll ? 'Single' : 'All Pages'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
            className="p-1 rounded border border-zinc-200 hover:bg-zinc-50 cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="font-mono text-[11px] font-semibold text-zinc-600 w-11 text-center tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
            className="p-1 rounded border border-zinc-200 hover:bg-zinc-50 cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Canvas Stage */}
      <div ref={containerRef} className="flex-1 overflow-auto p-4 space-y-4">
        {loading && (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-zinc-600 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-[#4C1D95]" />
            <span>Rendering {title}...</span>
          </div>
        )}

        {!loading && errorMsg && (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-center p-6">
            <FileWarning className="w-9 h-9 text-amber-600" />
            <p className="text-sm font-semibold text-zinc-900">Inline Preview Unavailable</p>
            <p className="text-xs text-zinc-600 max-w-md">{errorMsg}</p>
            {onDownload && (
              <button
                type="button"
                onClick={() => onDownload()}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Download PDF
              </button>
            )}
          </div>
        )}

        {!loading && !errorMsg && pdfDoc && (
          viewAll
            ? Array.from({ length: numPages }, (_, idx) => (
                <SinglePageCanvas
                  key={`${pageNumber}-${idx + 1}-${zoom}`}
                  pdfDoc={pdfDoc}
                  pageNumber={idx + 1}
                  scale={effectiveScale}
                />
              ))
            : (
                <SinglePageCanvas
                  key={`single-${pageNumber}-${zoom}`}
                  pdfDoc={pdfDoc}
                  pageNumber={pageNumber}
                  scale={effectiveScale}
                />
              )
        )}
      </div>
    </div>
  );
};
