"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Editor, { loader } from "@monaco-editor/react";
import {
  AlertTriangle,
  Check,
  Code2,
  Download,
  FileText,
  Printer,
  RefreshCw,
  Ruler,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  evaluateFormulaOutputs,
  renderMigrationHTML,
} from "@/lib/geopermits/evaluator";
import { defineGeoPermitsMonacoTheme } from "@/lib/geopermits/monacoTheme";
import { FormValues, WorkflowActivity, WorkflowDefinition } from "@/lib/geopermits/types";
import { Badge, Button, SELECT_FIELD_CLASS } from "./ui/Primitives";
import { ResizableSplitPane } from "./ui/ResizableSplitPane";

loader.config({ paths: { vs: "/vs" } });

interface LivePdfHtmlEditorProps {
  workflow: WorkflowDefinition;
  values: FormValues;
  editorTheme: "vs" | "vs-dark" | "geopermits-dark" | "geopermits-light";
  editorFontSize?: number;
  onSyncTemplateToJson: (activityName: string, updatedHtml: string) => void;
}

export function LivePdfHtmlEditor({
  workflow,
  values,
  editorTheme,
  editorFontSize = 15,
  onSyncTemplateToJson,
}: LivePdfHtmlEditorProps) {
  const templates = useMemo(
    () =>
      (workflow.Activities || []).filter(
        (a) => (a.Type || "").toLowerCase() === "printtemplate" || Boolean(a.MigrationHTMLTemplate)
      ),
    [workflow]
  );

  const [selectedName, setSelectedName] = useState<string>(templates[0]?.ActivityName || "");
  const [draftHtmlByTemplate, setDraftHtmlByTemplate] = useState<Record<string, string>>({});
  const [pageSize, setPageSize] = useState<"A4" | "Letter">("A4");
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("portrait");
  const [zoom, setZoom] = useState<number>(75);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [justSynced, setJustSynced] = useState(false);
  const [measuredSheetHeight, setMeasuredSheetHeight] = useState<number | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const deskRef = useRef<HTMLDivElement | null>(null);
  const wheelCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!templates.some((t) => t.ActivityName === selectedName) && templates[0]) {
      setSelectedName(templates[0].ActivityName);
    }
  }, [templates, selectedName]);

  const activeTemplate: WorkflowActivity | undefined =
    templates.find((t) => t.ActivityName === selectedName) || templates[0];

  const jsonTemplateHtml = activeTemplate?.MigrationHTMLTemplate ?? "";
  const activeHtml = activeTemplate
    ? draftHtmlByTemplate[activeTemplate.ActivityName] ?? jsonTemplateHtml
    : "";

  const isTemplateDirty =
    Boolean(activeTemplate) &&
    draftHtmlByTemplate[activeTemplate!.ActivityName] !== undefined &&
    draftHtmlByTemplate[activeTemplate!.ActivityName] !== jsonTemplateHtml;

  const docName = activeTemplate?.DocumentNameFormula
    ? evaluateFormulaOutputs(activeTemplate.DocumentNameFormula, values) || activeTemplate.ActivityName
    : activeTemplate?.ActivityName || "Document";

  const { renderedHtml, missingTokens } = useMemo(() => {
    if (!activeHtml) {
      return { renderedHtml: "", missingTokens: [] };
    }
    return renderMigrationHTML(activeHtml, workflow, values);
  }, [activeHtml, workflow, values]);

  const paperDims = useMemo(() => {
    const base = pageSize === "A4" ? { w: 794, h: 1123 } : { w: 816, h: 1056 };
    return orientation === "portrait" ? base : { w: base.h, h: base.w };
  }, [pageSize, orientation]);

  const effectiveSheetHeight = Math.max(paperDims.h, measuredSheetHeight ?? 0);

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
              if (!img.src.startsWith("data:")) img.crossOrigin = "anonymous";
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
            placeholder.textContent = "[External Logo - Use Print/Save PDF for remote images]";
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

      const pdf = new jsPDF({
        orientation,
        unit: "mm",
        format: pageSize === "A4" ? "a4" : "letter",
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
      <div className="h-full flex items-center justify-center p-6 bg-[#f8fafc] dark:bg-[#09090b]">
        <div className="bg-white dark:bg-[#111114] border border-slate-200 dark:border-zinc-800 rounded-2xl p-10 text-center space-y-3 max-w-md shadow-2xs">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-zinc-800 text-slate-400 dark:text-zinc-500 flex items-center justify-center mx-auto">
            <FileText className="w-6 h-6" />
          </div>
          <div className="text-[18px] font-semibold text-slate-900 dark:text-zinc-100">
            No MigrationHTMLTemplate Found
          </div>
          <p className="text-[14px] text-slate-500 dark:text-zinc-400">
            This workflow JSON does not currently contain a <code className="font-mono bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded">printtemplate</code> activity or <code className="font-mono bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded">MigrationHTMLTemplate</code> property.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full min-h-0 flex flex-col bg-[#f8fafc] dark:bg-[#09090b] overflow-hidden">
      {/* PDF HTML Editor Toolbar */}
      <div className="shrink-0 bg-white dark:bg-[#111114] border-b border-slate-200 dark:border-zinc-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-[14px] font-semibold text-slate-800 dark:text-zinc-200">
            <Code2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Template:</span>
          </div>
          <select
            value={activeTemplate?.ActivityName || ""}
            onChange={(e) => setSelectedName(e.target.value)}
            className={`rounded-lg px-3 h-8 text-[14px] font-medium max-w-[260px] ${SELECT_FIELD_CLASS}`}
          >
            {templates.map((tpl) => (
              <option key={tpl.ActivityName} value={tpl.ActivityName}>
                {tpl.ActivityName}
              </option>
            ))}
          </select>

          {isTemplateDirty && <Badge tone="amber">Unsynced HTML Edits</Badge>}
          {justSynced && (
            <Badge tone="emerald">
              <Check className="w-3.5 h-3.5" /> Synced to JSON
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={pageSize}
            onChange={(e) => setPageSize(e.target.value as "A4" | "Letter")}
            className={`rounded-lg px-2.5 h-8 text-[14px] ${SELECT_FIELD_CLASS}`}
          >
            <option value="A4">A4</option>
            <option value="Letter">Letter</option>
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
              onClick={() => setZoom((z) => Math.max(45, z - 10))}
              className="p-1.5 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
              title="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="px-2 text-[14px] font-medium text-slate-800 dark:text-zinc-200 tabular-nums">{zoom}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(125, z + 10))}
              className="p-1.5 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
              title="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowGuides((v) => !v)}
            className={`px-3 h-8 rounded-lg border text-[14px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              showGuides
                ? "bg-blue-50 dark:bg-blue-500/15 border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-300"
                : "bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800"
            }`}
          >
            <Ruler className="w-4 h-4" /> Guides
          </button>

          {isTemplateDirty && activeTemplate && (
            <>
              <Button
                variant="outline"
                size="xs"
                onClick={() =>
                  setDraftHtmlByTemplate((prev) => {
                    const next = { ...prev };
                    delete next[activeTemplate.ActivityName];
                    return next;
                  })
                }
              >
                <RefreshCw className="w-3.5 h-3.5" /> Revert HTML
              </Button>
              <Button
                variant="primary"
                size="xs"
                onClick={() => {
                  onSyncTemplateToJson(activeTemplate.ActivityName, activeHtml);
                  setDraftHtmlByTemplate((prev) => {
                    const next = { ...prev };
                    delete next[activeTemplate.ActivityName];
                    return next;
                  });
                  setJustSynced(true);
                  setTimeout(() => setJustSynced(false), 2500);
                }}
              >
                <Check className="w-4 h-4" /> Sync HTML to JSON
              </Button>
            </>
          )}

          <Button variant="outline" size="xs" onClick={handlePrintPdf}>
            <Printer className="w-4 h-4" /> Print
          </Button>
          <Button
            variant="primary"
            size="xs"
            disabled={exportingPdf}
            onClick={handleDownloadPdf}
          >
            <Download className="w-4 h-4" />
            {exportingPdf ? "Exporting..." : "PDF"}
          </Button>
        </div>
      </div>

      {exportNotice && (
        <div className="shrink-0 bg-amber-50 dark:bg-amber-950/60 border-b border-amber-300 dark:border-amber-500/40 px-4 py-2 text-[14px] text-amber-900 dark:text-amber-200">
          {exportNotice}
        </div>
      )}

      {missingTokens.length > 0 && (
        <div className="shrink-0 bg-amber-50/90 dark:bg-amber-950/60 border-b border-amber-300 dark:border-amber-500/40 px-4 py-2 text-[14px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong>{missingTokens.length} unmapped token(s):</strong>{" "}
            <span className="font-mono text-[13px]">
              {missingTokens.map((t) => `\${${t}}`).join(", ")}
            </span>
          </div>
        </div>
      )}

      {/* Resizable Split Screen: Monaco HTML/CSS Editor (Left) + A4 Live PDF Preview (Right) */}
      <div className="flex-1 min-h-0 overflow-hidden">
        <ResizableSplitPane
          storageKey="geopermits-qa-pdf-split"
          defaultRatio={50}
          minRatio={25}
          maxRatio={75}
          left={
            <div className="h-full min-h-0 bg-white dark:bg-[#09090b] flex flex-col overflow-hidden">
              <div className="h-10 shrink-0 px-3.5 border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-[#111114] flex items-center justify-between text-[14px]">
                <span className="font-semibold text-slate-800 dark:text-zinc-200 truncate">
                  MigrationHTMLTemplate (HTML / CSS)
                </span>
                <span className="text-[12px] text-slate-400 dark:text-zinc-500 font-mono">html</span>
              </div>
              <div className="flex-1 min-h-0">
                <Editor
                  height="100%"
                  language="html"
                  theme={editorTheme}
                  value={activeHtml}
                  beforeMount={defineGeoPermitsMonacoTheme}
                  onChange={(val) => {
                    if (!activeTemplate) return;
                    setDraftHtmlByTemplate((prev) => ({
                      ...prev,
                      [activeTemplate.ActivityName]: val ?? "",
                    }));
                  }}
                  options={{
                    minimap: { enabled: false },
                    fontSize: editorFontSize,
                    lineHeight: Math.round(editorFontSize * 1.6),
                    lineNumbers: "on",
                    folding: true,
                    wordWrap: "on",
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                    tabSize: 2,
                    padding: { top: 10, bottom: 10 },
                  }}
                />
              </div>
            </div>
          }
          right={
            <div
              ref={deskRef}
              className="h-full min-h-0 bg-paper-desk p-5 overflow-auto flex flex-col items-center gap-3"
            >
              <div className="text-[12px] font-medium text-slate-600 dark:text-zinc-200 bg-white/95 dark:bg-zinc-900/95 border border-slate-200 dark:border-zinc-700 px-3.5 py-1 rounded-full shadow-2xs shrink-0">
                {docName} · {pageSize} {orientation} · {zoom}%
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
                    title={`live-pdf-${activeTemplate?.ActivityName}`}
                    srcDoc={previewSrcDoc}
                    onLoad={syncIframeLayoutAndWheel}
                    scrolling="no"
                    className="w-full h-full border-0 bg-white"
                  />
                </div>
              </div>
            </div>
          }
        />
      </div>
    </div>
  );
}
