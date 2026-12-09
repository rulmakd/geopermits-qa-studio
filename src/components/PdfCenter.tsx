"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Maximize2,
  Printer,
  RefreshCw,
  Ruler,
  ShieldCheck,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  evaluateFormulaOutputs,
  renderMigrationHTML,
} from "@/lib/geopermits/evaluator";
import { FormValues, WorkflowActivity, WorkflowDefinition } from "@/lib/geopermits/types";
import { Badge, Button, Card, SegmentedControl, SELECT_FIELD_CLASS } from "./ui/Primitives";

interface PdfCenterProps {
  workflow: WorkflowDefinition;
  values: FormValues;
  initialTemplateName?: string;
  onAutoFillTestValues: () => void;
}

interface ImageAuditResult {
  src: string;
  status: "checking" | "ok" | "error";
  width?: number;
  height?: number;
  sasExpiry?: string;
}

export function PdfCenter({
  workflow,
  values,
  initialTemplateName,
  onAutoFillTestValues,
}: PdfCenterProps) {
  const templates = useMemo(
    () =>
      (workflow.Activities || []).filter(
        (a) => (a.Type || "").toLowerCase() === "printtemplate" || Boolean(a.MigrationHTMLTemplate)
      ),
    [workflow]
  );

  const [selectedName, setSelectedName] = useState<string>(
    initialTemplateName || templates[0]?.ActivityName || ""
  );
  const [pageSize, setPageSize] = useState<"A4" | "Letter">("A4");
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("portrait");
  const [zoom, setZoom] = useState<number>(85);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<"preview" | "source" | "tokens">("preview");
  const [editedTemplates, setEditedTemplates] = useState<Record<string, string>>({});
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [imageAudits, setImageAudits] = useState<ImageAuditResult[]>([]);
  const [measuredSheetHeight, setMeasuredSheetHeight] = useState<number | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const deskRef = useRef<HTMLDivElement | null>(null);
  const wheelCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (initialTemplateName && templates.some((t) => t.ActivityName === initialTemplateName)) {
      setSelectedName(initialTemplateName);
    } else if (!templates.some((t) => t.ActivityName === selectedName) && templates[0]) {
      setSelectedName(templates[0].ActivityName);
    }
  }, [initialTemplateName, templates, selectedName]);

  const activeTemplate: WorkflowActivity | undefined =
    templates.find((t) => t.ActivityName === selectedName) || templates[0];

  const rawHtml = activeTemplate
    ? editedTemplates[activeTemplate.ActivityName] ?? activeTemplate.MigrationHTMLTemplate ?? ""
    : "";

  const docName = activeTemplate?.DocumentNameFormula
    ? evaluateFormulaOutputs(activeTemplate.DocumentNameFormula, values) || activeTemplate.ActivityName
    : activeTemplate?.ActivityName || "Document";

  const { renderedHtml, missingTokens, resolvedTokens } = useMemo(() => {
    if (!rawHtml) {
      return { renderedHtml: "", missingTokens: [], resolvedTokens: {} };
    }
    return renderMigrationHTML(rawHtml, workflow, values);
  }, [rawHtml, workflow, values]);

  // Audit <img> logos & SAS expiry in the active template
  useEffect(() => {
    if (!rawHtml) {
      setImageAudits([]);
      return;
    }
    const srcs = [...rawHtml.matchAll(/<img[^>]*src=['"]([^'"]+)['"]/gi)].map((m) => m[1]);
    if (srcs.length === 0) {
      setImageAudits([]);
      return;
    }
    const initial: ImageAuditResult[] = srcs.map((src) => {
      const seMatch = src.match(/[?&]se=([^&]+)/i);
      return {
        src,
        status: "checking",
        sasExpiry: seMatch ? decodeURIComponent(seMatch[1]) : undefined,
      };
    });
    setImageAudits(initial);

    srcs.forEach((src, idx) => {
      const img = new window.Image();
      img.onload = () => {
        setImageAudits((prev) =>
          prev.map((item, i) =>
            i === idx
              ? { ...item, status: "ok", width: img.naturalWidth, height: img.naturalHeight }
              : item
          )
        );
      };
      img.onerror = () => {
        setImageAudits((prev) =>
          prev.map((item, i) => (i === idx ? { ...item, status: "error" } : item))
        );
      };
      img.src = src;
    });
  }, [rawHtml]);

  // Compute paper dimensions in px (at 96dpi)
  const paperDims = useMemo(() => {
    const base = pageSize === "A4" ? { w: 794, h: 1123 } : { w: 816, h: 1056 };
    return orientation === "portrait" ? base : { w: base.h, h: base.w };
  }, [pageSize, orientation]);

  const effectiveSheetHeight = Math.max(paperDims.h, measuredSheetHeight ?? 0);

  // Build srcDoc with optional margin/page-break guide CSS & print layout rules
  const previewSrcDoc = useMemo(() => {
    const printCss = `<style data-qa-print>@page{size:${pageSize} ${orientation};margin:10mm}</style>`;
    const guideCss = showGuides
      ? `<style data-qa-guides>
          html, body { background: #fff; }
          @media screen {
            body::after {
              content: "";
              position: fixed;
              inset: 8mm;
              border: 1px dashed rgba(37, 99, 235, 0.35);
              pointer-events: none;
              z-index: 9999;
            }
          }
        </style>`
      : "";

    if (/<html/i.test(renderedHtml)) {
      if (/<\/head>/i.test(renderedHtml)) {
        return renderedHtml.replace(/<\/head>/i, `${printCss}${guideCss}</head>`);
      }
      return `${printCss}${guideCss}${renderedHtml}`;
    }
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>@page{size:${pageSize} ${orientation};margin:10mm}body{font-family:Arial,Helvetica,sans-serif;margin:10mm;color:#111}</style>${guideCss}</head><body>${renderedHtml}</body></html>`;
  }, [renderedHtml, showGuides, pageSize, orientation]);

  useEffect(() => {
    setMeasuredSheetHeight(null);
  }, [selectedName, pageSize, orientation, previewSrcDoc]);

  useEffect(() => {
    return () => {
      wheelCleanupRef.current?.();
      wheelCleanupRef.current = null;
    };
  }, []);

  const syncIframeLayoutAndWheel = useCallback(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument;
      const win = iframe.contentWindow;
      if (doc) {
        const measure = () => {
          const h = Math.max(
            paperDims.h,
            doc.documentElement?.scrollHeight || 0,
            doc.body?.scrollHeight || 0
          );
          if (h > 0) setMeasuredSheetHeight(h);
        };
        measure();
        setTimeout(measure, 120);
        setTimeout(measure, 400);
      }
      if (win) {
        wheelCleanupRef.current?.();
        const onWheel = (e: WheelEvent) => {
          if (e.ctrlKey || e.metaKey || !deskRef.current) return;
          e.preventDefault();
          deskRef.current.scrollBy({
            top: e.deltaY,
            left: e.deltaX,
            behavior: "auto",
          });
        };
        win.addEventListener("wheel", onWheel, { passive: false });
        wheelCleanupRef.current = () => {
          try {
            win.removeEventListener("wheel", onWheel);
          } catch {
            // Ignore detached window errors
          }
        };
      }
    } catch {
      // Ignore cross-origin edge cases
    }
  }, [paperDims.h]);

  const handlePrintPdf = () => {
    setExportNotice(null);
    const win = iframeRef.current?.contentWindow;
    if (win) {
      win.focus();
      win.print();
    }
  };

  const handleDownloadHtml = () => {
    const blob = new Blob([previewSrcDoc], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${docName.replace(/[^A-Za-z0-9_-]+/g, "_")}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdf = async () => {
    if (!renderedHtml) return;
    setExportingPdf(true);
    setExportNotice(null);

    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import("html2canvas"),
        import("jspdf"),
      ]);

      const container = document.createElement("div");
      container.style.position = "fixed";
      container.style.left = "-99999px";
      container.style.top = "0";
      container.style.width = `${paperDims.w}px`;
      container.style.background = "#ffffff";
      container.style.padding = "0";

      const styleTags = (renderedHtml.match(/<style[\s\S]*?<\/style>/gi) || []).join("\n");
      const bodyMatch = renderedHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
      const innerBody = bodyMatch
        ? bodyMatch[1]
        : renderedHtml.replace(/<\/?(html|head|!DOCTYPE)[^>]*>/gi, "");

      container.innerHTML = `${styleTags}<div style="width:${paperDims.w}px;background:#fff;padding:12px;">${innerBody}</div>`;
      document.body.appendChild(container);

      const imgs = Array.from(container.querySelectorAll("img"));
      await Promise.all(
        imgs.map(
          (img) =>
            new Promise<void>((resolve) => {
              if (!img.src.startsWith("data:")) {
                img.crossOrigin = "anonymous";
              }
              if (img.complete) return resolve();
              img.onload = () => resolve();
              img.onerror = () => resolve();
              setTimeout(resolve, 2500);
            })
        )
      );

      let canvas: HTMLCanvasElement;
      try {
        canvas = await html2canvas(container, {
          scale: 2,
          useCORS: true,
          allowTaint: false,
          backgroundColor: "#ffffff",
          width: paperDims.w,
        });
      } catch {
        imgs.forEach((img) => {
          if (!img.src.startsWith("data:")) {
            const placeholder = document.createElement("div");
            placeholder.textContent =
              "[External Logo - Use Print/Save PDF for CORS-restricted images]";
            placeholder.style.fontSize = "9px";
            placeholder.style.color = "#64748b";
            placeholder.style.border = "1px dashed #cbd5e1";
            placeholder.style.padding = "6px";
            img.replaceWith(placeholder);
          }
        });
        setExportNotice(
          "External logo host blocked canvas CORS; exported PDF with placeholder logo. Use 'Print / Save PDF' for full-resolution remote logos."
        );
        canvas = await html2canvas(container, {
          scale: 2,
          useCORS: true,
          backgroundColor: "#ffffff",
          width: paperDims.w,
        });
      }

      document.body.removeChild(container);

      const pdfFormat = pageSize === "A4" ? "a4" : "letter";
      const pdf = new jsPDF({
        orientation,
        unit: "mm",
        format: pdfFormat,
      });

      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const imgData = canvas.toDataURL("image/png");
      const imgWidth = pageW;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;

      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
      heightLeft -= pageH;

      while (heightLeft > 2) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
        heightLeft -= pageH;
      }

      pdf.save(`${docName.replace(/[^A-Za-z0-9_-]+/g, "_")}.pdf`);
    } catch (err) {
      setExportNotice(`PDF generation error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setExportingPdf(false);
    }
  };

  if (templates.length === 0) {
    return (
      <div className="h-full overflow-y-auto p-6 flex items-center justify-center">
        <Card className="p-12 text-center space-y-3 max-w-2xl w-full">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-zinc-800 text-slate-400 dark:text-zinc-500 flex items-center justify-center mx-auto">
            <FileText className="w-6 h-6" />
          </div>
          <h3 className="text-[18px] font-semibold text-slate-900 dark:text-zinc-100">
            No PDF Templates Found
          </h3>
          <p className="text-[14px] text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
            This uploaded workflow JSON does not contain any activities with{" "}
            <code className="font-mono bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded">
              MigrationHTMLTemplate
            </code>
            .
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="h-full min-h-0 flex flex-col overflow-hidden bg-[#f8fafc] dark:bg-[#09090b]">
      {/* Pinned Top Header */}
      <div className="shrink-0 bg-white dark:bg-[#111114] border-b border-slate-200 dark:border-zinc-800 px-4 md:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
            PDF Center
          </h1>
          <p className="text-[14px] text-slate-600 dark:text-zinc-400">
            Inspect live A4/Letter rendered templates, token mapping, margins, and export PDFs.
          </p>
        </div>
      </div>

      {/* Full-Height Split Layout: Scrollable Left Rail + Scrollable Document Preview */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
      {/* Left Rail: Document Thumbnails & Template Validation */}
      <aside className="w-full lg:w-80 xl:w-96 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-[#0c0c0f] overflow-y-auto p-4 space-y-4 max-h-[260px] lg:max-h-none">
        <Card className="p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Generated PDFs ({templates.length})
            </h3>
            <button
              type="button"
              onClick={onAutoFillTestValues}
              className="inline-flex items-center gap-1.5 text-[13px] text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" /> Fill Data
            </button>
          </div>

          <div className="space-y-2 pr-0.5">
            {templates.map((tpl) => {
              const isSel = tpl.ActivityName === activeTemplate?.ActivityName;
              const tplHtml = editedTemplates[tpl.ActivityName] ?? tpl.MigrationHTMLTemplate ?? "";
              const tplCheck = renderMigrationHTML(tplHtml, workflow, values);
              const sizeKb = Math.round(((tpl.MigrationHTMLTemplate?.length || 0) / 1024) * 10) / 10;

              return (
                <button
                  key={tpl.ActivityName}
                  type="button"
                  onClick={() => setSelectedName(tpl.ActivityName)}
                  className={`w-full text-left p-3 rounded-xl border transition-all duration-150 cursor-pointer flex items-start gap-3 ${
                    isSel
                      ? "bg-blue-50/70 dark:bg-blue-500/15 border-blue-400 dark:border-blue-500/60 ring-1 ring-blue-200/80 dark:ring-blue-500/30 shadow-2xs"
                      : "bg-white dark:bg-[#111114] border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 hover:bg-slate-50/70 dark:hover:bg-zinc-800/50"
                  }`}
                >
                  {/* Live A4 Miniature Thumbnail — always keep paper background white */}
                  <div className="w-[46px] h-[64px] shrink-0 rounded border border-slate-200 dark:border-zinc-700 bg-white overflow-hidden relative shadow-2xs pointer-events-none">
                    <iframe
                      title={`thumb-${tpl.ActivityName}`}
                      srcDoc={tplCheck.renderedHtml}
                      tabIndex={-1}
                      sandbox="allow-same-origin"
                      style={{
                        width: "794px",
                        height: "1123px",
                        transform: "scale(0.058)",
                        transformOrigin: "top left",
                      }}
                      className="border-0 bg-white pointer-events-none"
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="text-[14px] font-semibold text-slate-900 dark:text-zinc-100 leading-snug line-clamp-2">
                        {tpl.ActivityName}
                      </span>
                      {tplCheck.missingTokens.length > 0 ? (
                        <AlertTriangle
                          className="w-4 h-4 text-amber-500 shrink-0 mt-0.5"
                          aria-label={`${tplCheck.missingTokens.length} unmapped tokens`}
                        />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-slate-500 dark:text-zinc-400">
                      <span>{tpl.VisibleToApplicant ? "Applicant" : "Internal"}</span>
                      <span>·</span>
                      <span className="tabular-nums">{sizeKb} KB</span>
                    </div>

                    {tplCheck.missingTokens.length > 0 && (
                      <span className="inline-block px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] font-medium">
                        {tplCheck.missingTokens.length} unmapped token
                        {tplCheck.missingTokens.length === 1 ? "" : "s"}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Template Validation & Asset Audit Card */}
        <Card className="p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <h4 className="text-[12px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Layout &amp; Asset Checks
            </h4>
            <Badge tone={missingTokens.length === 0 ? "emerald" : "amber"}>
              {missingTokens.length === 0 ? "Tokens OK" : `${missingTokens.length} Missing`}
            </Badge>
          </div>

          <div className="space-y-2.5 text-[14px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-600 dark:text-zinc-400">@page CSS rule</span>
              {/@page\b/i.test(rawHtml) ? (
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">Present</span>
              ) : (
                <span className="text-amber-700 dark:text-amber-400 font-medium">Not defined</span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600 dark:text-zinc-400">Header / Dept block</span>
              {/header|dept-title|title-section/i.test(rawHtml) ? (
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">Detected</span>
              ) : (
                <span className="text-slate-500 dark:text-zinc-500">Plain / None</span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600 dark:text-zinc-400">Footer / Notes block</span>
              {/footer|warning-section|bottom-grid/i.test(rawHtml) ? (
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">Detected</span>
              ) : (
                <span className="text-slate-500 dark:text-zinc-500">None detected</span>
              )}
            </div>
          </div>

          {imageAudits.length > 0 ? (
            <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 space-y-2">
              <div className="text-[13px] font-medium text-slate-600 dark:text-zinc-400 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-slate-400 dark:text-zinc-500" />
                Embedded Images ({imageAudits.length})
              </div>
              {imageAudits.map((img, i) => (
                <div
                  key={i}
                  className="bg-slate-50 dark:bg-zinc-900/60 border border-slate-200/80 dark:border-zinc-800 rounded-lg p-2.5 text-[13px] space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-800 dark:text-zinc-200">
                      Image #{i + 1}
                    </span>
                    {img.status === "ok" ? (
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium tabular-nums">
                        Loaded ({img.width}×{img.height})
                      </span>
                    ) : img.status === "error" ? (
                      <span className="text-rose-600 dark:text-rose-400 font-medium">
                        Failed to Load
                      </span>
                    ) : (
                      <span className="text-slate-400 dark:text-zinc-500">Checking...</span>
                    )}
                  </div>
                  {img.sasExpiry && (
                    <div className="text-[12px] text-slate-500 dark:text-zinc-400">
                      SAS Expiry: {img.sasExpiry}
                    </div>
                  )}
                  <div
                    className="text-[12px] font-mono text-slate-400 dark:text-zinc-500 truncate"
                    title={img.src}
                  >
                    {img.src}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[13px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/30 rounded-lg p-3">
              No &lt;img&gt; logo found in this template.
            </div>
          )}
        </Card>
      </aside>

      {/* Main Document Preview & Inspector */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden p-4 gap-3">
        {/* Pinned Document Toolbar */}
        <Card className="shrink-0 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              size="xs"
              value={viewMode}
              onChange={setViewMode}
              options={[
                {
                  value: "preview",
                  label: (
                    <>
                      <Eye className="w-4 h-4" /> Preview
                    </>
                  ),
                },
                {
                  value: "tokens",
                  label: (
                    <>
                      <AlertTriangle className="w-4 h-4" /> Tokens (
                      {Object.keys(resolvedTokens).length})
                    </>
                  ),
                },
                {
                  value: "source",
                  label: (
                    <>
                      <Code2 className="w-4 h-4" /> HTML/CSS
                    </>
                  ),
                },
              ]}
            />

            {viewMode === "preview" && (
              <>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(e.target.value as "A4" | "Letter")}
                  className={`rounded-lg px-2.5 h-8 text-[14px] ${SELECT_FIELD_CLASS}`}
                >
                  <option value="A4">A4 (210×297mm)</option>
                  <option value="Letter">Letter (8.5×11in)</option>
                </select>
                <select
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as "portrait" | "landscape")}
                  className={`rounded-lg px-2.5 h-8 text-[14px] ${SELECT_FIELD_CLASS}`}
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>

                <div className="inline-flex items-center border border-slate-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 h-8 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(50, z - 10))}
                    className="p-1.5 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                    title="Zoom out"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <select
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="px-1.5 py-1 text-[14px] bg-transparent text-slate-800 dark:text-zinc-100 dark:[color-scheme:dark] font-medium tabular-nums outline-none cursor-pointer"
                  >
                    <option value={65} className="dark:bg-[#111114]">65%</option>
                    <option value={75} className="dark:bg-[#111114]">75%</option>
                    <option value={85} className="dark:bg-[#111114]">85%</option>
                    <option value={100} className="dark:bg-[#111114]">100%</option>
                    <option value={115} className="dark:bg-[#111114]">115%</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(130, z + 10))}
                    className="p-1.5 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                    title="Zoom in"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowGuides((v) => !v)}
                  className={`px-3 h-8 rounded-lg border text-[14px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                    showGuides
                      ? "bg-blue-50 dark:bg-blue-500/15 border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-300"
                      : "bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800"
                  }`}
                >
                  <Ruler className="w-4 h-4" /> Guides
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="xs" onClick={handleDownloadHtml}>
              <Download className="w-4 h-4" /> HTML
            </Button>
            <Button variant="outline" size="xs" onClick={handlePrintPdf}>
              <Printer className="w-4 h-4" /> Print / Save PDF
            </Button>
            <Button
              variant="primary"
              size="xs"
              disabled={exportingPdf}
              onClick={handleDownloadPdf}
            >
              <Download className="w-4 h-4" />
              {exportingPdf ? "Generating..." : "Download PDF"}
            </Button>
          </div>
        </Card>

        {exportNotice && (
          <div className="shrink-0 bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/35 rounded-xl px-4 py-2.5 text-[14px] text-amber-900 dark:text-amber-200">
            {exportNotice}
          </div>
        )}

        {missingTokens.length > 0 && (
          <div className="shrink-0 bg-amber-50/90 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/35 rounded-xl px-4 py-2.5 text-[14px] text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong>{missingTokens.length} unmapped placeholder(s) in this PDF:</strong>{" "}
              <span className="font-mono text-[13px]">
                {missingTokens.map((t) => `\${${t}}`).join(", ")}
              </span>
            </div>
          </div>
        )}

        {/* A4 / Letter Document Preview — Dark Desk Surrounding White Document Sheet */}
        {viewMode === "preview" && (
          <div
            ref={deskRef}
            className="flex-1 min-h-0 bg-paper-desk border border-slate-200/90 dark:border-zinc-800 rounded-xl p-6 md:p-8 overflow-auto flex flex-col items-center gap-3"
          >
            <div className="shrink-0 flex items-center gap-2 text-[13px] font-medium text-slate-600 dark:text-zinc-200 bg-white/90 dark:bg-zinc-900/95 backdrop-blur-xs border border-slate-200/80 dark:border-zinc-700 px-3.5 py-1 rounded-full shadow-2xs">
              <span>{docName}</span>
              <span>·</span>
              <span>
                {pageSize} {orientation}
              </span>
              <span>·</span>
              <span className="tabular-nums">{zoom}%</span>
            </div>

            <div
              style={{
                width: `${(paperDims.w * zoom) / 100}px`,
                height: `${(effectiveSheetHeight * zoom) / 100}px`,
              }}
              className="relative shrink-0"
            >
              <div
                style={{
                  width: `${paperDims.w}px`,
                  height: `${effectiveSheetHeight}px`,
                  transform: `scale(${zoom / 100})`,
                  transformOrigin: "top left",
                }}
                className="bg-white shadow-xl ring-1 ring-slate-900/5 overflow-hidden rounded-xs"
              >
                <iframe
                  ref={iframeRef}
                  title={`pdf-sheet-${activeTemplate?.ActivityName}`}
                  srcDoc={previewSrcDoc}
                  onLoad={syncIframeLayoutAndWheel}
                  scrolling="no"
                  className="w-full h-full border-0 bg-white"
                />
              </div>
            </div>
          </div>
        )}

        {/* Token Validation Table */}
        {viewMode === "tokens" && (
          <Card className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="shrink-0 px-5 py-3.5 border-b border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/60 flex flex-wrap items-center justify-between gap-2">
              <div className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
                Template Variable Mapping ({Object.keys(resolvedTokens).length} tokens)
              </div>
              <Button variant="subtle-blue" size="xs" onClick={onAutoFillTestValues}>
                <Sparkles className="w-3.5 h-3.5" /> Populate Sample Data
              </Button>
            </div>
            <div className="flex-1 min-h-0 overflow-auto">
              <table className="w-full text-[14px] text-left border-collapse">
                <thead className="bg-slate-50 dark:bg-zinc-900/70 text-slate-500 dark:text-zinc-400 border-b border-slate-200/80 dark:border-zinc-800 text-[12px] uppercase tracking-wider font-semibold sticky top-0 z-10">
                  <tr>
                    <th className="py-3 px-5">Token</th>
                    <th className="py-3 px-5">Status</th>
                    <th className="py-3 px-5">Current Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {Object.entries(resolvedTokens).map(([tok, val]) => {
                    const isMissing = missingTokens.includes(tok);
                    return (
                      <tr
                        key={tok}
                        className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/40 transition-colors"
                      >
                        <td className="py-3 px-5 font-mono text-slate-800 dark:text-zinc-200">
                          {`\${${tok}}`}
                        </td>
                        <td className="py-3 px-5">
                          {isMissing ? (
                            <Badge tone="rose">Unmapped in Workflow</Badge>
                          ) : val ? (
                            <Badge tone="emerald">Populated</Badge>
                          ) : (
                            <Badge tone="neutral">Mapped (Empty)</Badge>
                          )}
                        </td>
                        <td className="py-3 px-5 text-slate-700 dark:text-zinc-300 max-w-md truncate">
                          {val || "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* Source Editor */}
        {viewMode === "source" && activeTemplate && (
          <Card className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="shrink-0 px-5 py-3 border-b border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/60 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                <Maximize2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                Live MigrationHTMLTemplate Editor
              </span>
              {editedTemplates[activeTemplate.ActivityName] !== undefined && (
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() =>
                    setEditedTemplates((prev) => {
                      const next = { ...prev };
                      delete next[activeTemplate.ActivityName];
                      return next;
                    })
                  }
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Reset to Uploaded JSON
                </Button>
              )}
            </div>
            <textarea
              value={rawHtml}
              onChange={(e) =>
                setEditedTemplates((prev) => ({
                  ...prev,
                  [activeTemplate.ActivityName]: e.target.value,
                }))
              }
              spellCheck={false}
              className="flex-1 min-h-0 w-full p-4 font-mono text-[14px] leading-relaxed text-slate-800 dark:text-zinc-100 bg-slate-50/50 dark:bg-[#09090b] outline-none resize-none overflow-auto"
            />
          </Card>
        )}
      </div>
      </div>
    </div>
  );
}
