"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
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
  editorTheme: "vs" | "vs-dark" | "geopermits-dark";
  onSyncTemplateToJson: (activityName: string, updatedHtml: string) => void;
}

export function LivePdfHtmlEditor({
  workflow,
  values,
  editorTheme,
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

  const iframeRef = useRef<HTMLIFrameElement | null>(null);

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
      <div className="h-full flex items-center justify-center p-6 bg-[#f8fafc] dark:bg-[#0A0A0A]">
        <div className="bg-white dark:bg-[#161616] border border-slate-200 dark:border-[#2A2A2A] rounded-xl p-10 text-center space-y-2.5 max-w-md shadow-2xs">
          <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-[#1C1C1C] text-slate-400 dark:text-[#737373] flex items-center justify-center mx-auto">
            <FileText className="w-5 h-5" />
          </div>
          <div className="text-sm font-semibold text-slate-900 dark:text-[#FAFAFA]">
            No MigrationHTMLTemplate Found
          </div>
          <p className="text-xs text-slate-500 dark:text-[#A3A3A3]">
            This workflow JSON does not currently contain a <code className="font-mono bg-slate-100 dark:bg-[#1C1C1C] px-1 py-0.5 rounded">printtemplate</code> activity or <code className="font-mono bg-slate-100 dark:bg-[#1C1C1C] px-1 py-0.5 rounded">MigrationHTMLTemplate</code> property.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full min-h-0 flex flex-col bg-[#f8fafc] dark:bg-[#0A0A0A] overflow-hidden">
      {/* PDF HTML Editor Toolbar */}
      <div className="shrink-0 bg-white dark:bg-[#161616] border-b border-slate-200 dark:border-[#2A2A2A] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-[#FAFAFA]">
            <Code2 className="w-4 h-4 text-blue-600 dark:text-white" />
            <span>Template:</span>
          </div>
          <select
            value={activeTemplate?.ActivityName || ""}
            onChange={(e) => setSelectedName(e.target.value)}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium max-w-[240px] ${SELECT_FIELD_CLASS}`}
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
              <Check className="w-3 h-3" /> Synced to JSON
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={pageSize}
            onChange={(e) => setPageSize(e.target.value as "A4" | "Letter")}
            className={`rounded-lg px-2 py-1 text-xs ${SELECT_FIELD_CLASS}`}
          >
            <option value="A4">A4</option>
            <option value="Letter">Letter</option>
          </select>

          <select
            value={orientation}
            onChange={(e) => setOrientation(e.target.value as "portrait" | "landscape")}
            className={`rounded-lg px-2 py-1 text-xs ${SELECT_FIELD_CLASS}`}
          >
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>

          <div className="inline-flex items-center border border-slate-200 dark:border-[#2A2A2A] rounded-lg bg-white dark:bg-[#1C1C1C] overflow-hidden">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(45, z - 10))}
              className="p-1.5 text-slate-500 dark:text-[#A3A3A3] hover:text-slate-900 dark:hover:text-[#FAFAFA] hover:bg-slate-50 dark:hover:bg-[#262626] cursor-pointer"
              title="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-xs font-medium text-slate-700 dark:text-[#FAFAFA] tabular-nums">{zoom}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(125, z + 10))}
              className="p-1.5 text-slate-500 dark:text-[#A3A3A3] hover:text-slate-900 dark:hover:text-[#FAFAFA] hover:bg-slate-50 dark:hover:bg-[#262626] cursor-pointer"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowGuides((v) => !v)}
            className={`px-2.5 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
              showGuides
                ? "bg-blue-50 dark:bg-white/10 border-blue-300 dark:border-white/35 text-blue-700 dark:text-white"
                : "bg-white dark:bg-[#1C1C1C] border-slate-200 dark:border-[#2A2A2A] text-slate-600 dark:text-[#A3A3A3] hover:bg-slate-50 dark:hover:bg-[#262626]"
            }`}
          >
            <Ruler className="w-3.5 h-3.5" /> Guides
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
                <RefreshCw className="w-3 h-3" /> Revert HTML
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
                <Check className="w-3.5 h-3.5" /> Sync HTML to JSON
              </Button>
            </>
          )}

          <Button variant="outline" size="xs" onClick={handlePrintPdf}>
            <Printer className="w-3.5 h-3.5" /> Print
          </Button>
          <Button
            variant="primary"
            size="xs"
            disabled={exportingPdf}
            onClick={handleDownloadPdf}
          >
            <Download className="w-3.5 h-3.5" />
            {exportingPdf ? "Exporting..." : "PDF"}
          </Button>
        </div>
      </div>

      {exportNotice && (
        <div className="shrink-0 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-500/30 px-3.5 py-1.5 text-xs text-amber-800 dark:text-amber-300">
          {exportNotice}
        </div>
      )}

      {missingTokens.length > 0 && (
        <div className="shrink-0 bg-amber-50/90 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-500/30 px-3.5 py-1.5 text-xs text-amber-900 dark:text-amber-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong>{missingTokens.length} unmapped token(s):</strong>{" "}
            <span className="font-mono text-[11px]">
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
            <div className="h-full min-h-0 bg-white dark:bg-[#0A0A0A] flex flex-col overflow-hidden">
              <div className="h-8 shrink-0 px-3 border-b border-slate-200 dark:border-[#2A2A2A] bg-slate-50/80 dark:bg-[#161616] flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-[#FAFAFA] truncate">
                  MigrationHTMLTemplate (HTML / CSS)
                </span>
                <span className="text-[11px] text-slate-400 dark:text-[#8A8A8A] font-mono">html</span>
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
                    fontSize: 12.5,
                    lineHeight: 19,
                    lineNumbers: "on",
                    folding: true,
                    wordWrap: "on",
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                    tabSize: 2,
                    padding: { top: 8, bottom: 8 },
                  }}
                />
              </div>
            </div>
          }
          right={
            <div className="h-full min-h-0 bg-paper-desk p-4 overflow-auto flex flex-col items-center gap-3">
              <div className="text-[11px] font-medium text-slate-600 dark:text-[#FAFAFA] bg-white/95 dark:bg-[#161616]/95 border border-slate-200 dark:border-[#2A2A2A] px-3 py-1 rounded-full shadow-2xs shrink-0">
                {docName} · {pageSize} {orientation} · {zoom}%
              </div>
              <div
                style={{
                  width: `${(paperDims.w * zoom) / 100}px`,
                  minHeight: `${(paperDims.h * zoom) / 100}px`,
                }}
                className="relative shrink-0"
              >
                <div
                  style={{
                    width: `${paperDims.w}px`,
                    height: `${paperDims.h}px`,
                    transform: `scale(${zoom / 100})`,
                    transformOrigin: "top left",
                  }}
                  className="bg-white shadow-xl ring-1 ring-slate-900/5 overflow-hidden"
                >
                  <iframe
                    ref={iframeRef}
                    title={`live-pdf-${activeTemplate?.ActivityName}`}
                    srcDoc={previewSrcDoc}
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
