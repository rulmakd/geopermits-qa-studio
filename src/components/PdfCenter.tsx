"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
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

  const iframeRef = useRef<HTMLIFrameElement | null>(null);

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
      <Card className="p-12 text-center space-y-2.5">
        <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-[#1C1C1C] text-slate-400 dark:text-[#737373] flex items-center justify-center mx-auto">
          <FileText className="w-5 h-5" />
        </div>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#FAFAFA]">
          No PDF Templates Found
        </h3>
        <p className="text-xs text-slate-500 dark:text-[#A3A3A3] max-w-md mx-auto">
          This uploaded workflow JSON does not contain any activities with{" "}
          <code className="font-mono bg-slate-100 dark:bg-[#1C1C1C] px-1 py-0.5 rounded">
            MigrationHTMLTemplate
          </code>
          .
        </p>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Left Rail: Document Thumbnails & Template Validation */}
      <div className="lg:col-span-3 space-y-3.5">
        <Card className="p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A3A3A3]">
              Generated PDFs ({templates.length})
            </h3>
            <button
              type="button"
              onClick={onAutoFillTestValues}
              className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-white hover:text-blue-700 dark:hover:text-neutral-200 font-medium cursor-pointer"
            >
              <Sparkles className="w-3 h-3" /> Fill Data
            </button>
          </div>

          <div className="space-y-2 max-h-[520px] overflow-y-auto pr-0.5">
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
                  className={`w-full text-left p-2.5 rounded-xl border transition-all duration-150 cursor-pointer flex items-start gap-2.5 ${
                    isSel
                      ? "bg-blue-50/70 dark:bg-white/10 border-blue-400 dark:border-white/70 ring-1 ring-blue-200/80 dark:ring-white/25 shadow-2xs"
                      : "bg-white dark:bg-[#0A0A0A] border-slate-200 dark:border-[#2A2A2A] hover:border-slate-300 dark:hover:border-[#404040] hover:bg-slate-50/70 dark:hover:bg-[#1C1C1C]/60"
                  }`}
                >
                  {/* Live A4 Miniature Thumbnail — always keep paper background white */}
                  <div className="w-[46px] h-[64px] shrink-0 rounded border border-slate-200 dark:border-[#2A2A2A] bg-white overflow-hidden relative shadow-2xs pointer-events-none">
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
                      <span className="text-xs font-semibold text-slate-900 dark:text-[#FAFAFA] leading-snug line-clamp-2">
                        {tpl.ActivityName}
                      </span>
                      {tplCheck.missingTokens.length > 0 ? (
                        <AlertTriangle
                          className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5"
                          aria-label={`${tplCheck.missingTokens.length} unmapped tokens`}
                        />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 dark:text-[#A3A3A3]">
                      <span>{tpl.VisibleToApplicant ? "Applicant" : "Internal"}</span>
                      <span>·</span>
                      <span className="tabular-nums">{sizeKb} KB</span>
                    </div>

                    {tplCheck.missingTokens.length > 0 && (
                      <span className="inline-block px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-[10px] font-medium">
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
        <Card className="p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A3A3A3] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-white" />
              Layout &amp; Asset Checks
            </h4>
            <Badge tone={missingTokens.length === 0 ? "emerald" : "amber"}>
              {missingTokens.length === 0 ? "Tokens OK" : `${missingTokens.length} Missing`}
            </Badge>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600 dark:text-[#A3A3A3]">@page CSS rule</span>
              {/@page\b/i.test(rawHtml) ? (
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">Present</span>
              ) : (
                <span className="text-amber-700 dark:text-amber-400 font-medium">Not defined</span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600 dark:text-[#A3A3A3]">Header / Dept block</span>
              {/header|dept-title|title-section/i.test(rawHtml) ? (
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">Detected</span>
              ) : (
                <span className="text-slate-500 dark:text-[#737373]">Plain / None</span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600 dark:text-[#A3A3A3]">Footer / Notes block</span>
              {/footer|warning-section|bottom-grid/i.test(rawHtml) ? (
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">Detected</span>
              ) : (
                <span className="text-slate-500 dark:text-[#737373]">None detected</span>
              )}
            </div>
          </div>

          {imageAudits.length > 0 ? (
            <div className="pt-2.5 border-t border-slate-100 dark:border-[#2A2A2A] space-y-2">
              <div className="text-[11px] font-medium text-slate-600 dark:text-[#A3A3A3] flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-slate-400 dark:text-[#737373]" />
                Embedded Images ({imageAudits.length})
              </div>
              {imageAudits.map((img, i) => (
                <div
                  key={i}
                  className="bg-slate-50 dark:bg-[#0A0A0A] border border-slate-200/80 dark:border-[#2A2A2A] rounded-lg p-2 text-[11px] space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700 dark:text-[#FAFAFA]">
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
                      <span className="text-slate-400 dark:text-[#737373]">Checking...</span>
                    )}
                  </div>
                  {img.sasExpiry && (
                    <div className="text-[10px] text-slate-500 dark:text-[#A3A3A3]">
                      SAS Expiry: {img.sasExpiry}
                    </div>
                  )}
                  <div
                    className="text-[10px] font-mono text-slate-400 dark:text-[#737373] truncate"
                    title={img.src}
                  >
                    {img.src}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/30 rounded-lg p-2.5">
              No &lt;img&gt; logo found in this template.
            </div>
          )}
        </Card>
      </div>

      {/* Main Document Preview & Inspector */}
      <div className="lg:col-span-9 space-y-3.5">
        {/* Document Toolbar */}
        <Card className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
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
                      <Eye className="w-3.5 h-3.5" /> Preview
                    </>
                  ),
                },
                {
                  value: "tokens",
                  label: (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5" /> Tokens (
                      {Object.keys(resolvedTokens).length})
                    </>
                  ),
                },
                {
                  value: "source",
                  label: (
                    <>
                      <Code2 className="w-3.5 h-3.5" /> HTML/CSS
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
                  className={`rounded-lg px-2.5 py-1 text-xs ${SELECT_FIELD_CLASS}`}
                >
                  <option value="A4">A4 (210×297mm)</option>
                  <option value="Letter">Letter (8.5×11in)</option>
                </select>
                <select
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as "portrait" | "landscape")}
                  className={`rounded-lg px-2.5 py-1 text-xs ${SELECT_FIELD_CLASS}`}
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>

                <div className="inline-flex items-center border border-slate-200 dark:border-[#2A2A2A] rounded-lg bg-white dark:bg-[#1C1C1C] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(50, z - 10))}
                    className="p-1.5 text-slate-500 dark:text-[#A3A3A3] hover:text-slate-900 dark:hover:text-[#FAFAFA] hover:bg-slate-50 dark:hover:bg-[#262626] cursor-pointer"
                    title="Zoom out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <select
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="px-1.5 py-1 text-xs bg-transparent text-slate-700 dark:text-[#FAFAFA] dark:[color-scheme:dark] font-medium tabular-nums outline-none cursor-pointer"
                  >
                    <option value={65} className="dark:bg-[#161616]">65%</option>
                    <option value={75} className="dark:bg-[#161616]">75%</option>
                    <option value={85} className="dark:bg-[#161616]">85%</option>
                    <option value={100} className="dark:bg-[#161616]">100%</option>
                    <option value={115} className="dark:bg-[#161616]">115%</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(130, z + 10))}
                    className="p-1.5 text-slate-500 dark:text-[#A3A3A3] hover:text-slate-900 dark:hover:text-[#FAFAFA] hover:bg-slate-50 dark:hover:bg-[#262626] cursor-pointer"
                    title="Zoom in"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowGuides((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                    showGuides
                      ? "bg-blue-50 dark:bg-white/10 border-blue-300 dark:border-white/35 text-blue-700 dark:text-white"
                      : "bg-white dark:bg-[#1C1C1C] border-slate-200 dark:border-[#2A2A2A] text-slate-600 dark:text-[#A3A3A3] hover:bg-slate-50 dark:hover:bg-[#262626]"
                  }`}
                >
                  <Ruler className="w-3.5 h-3.5" /> Guides
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="xs" onClick={handleDownloadHtml}>
              <Download className="w-3.5 h-3.5" /> HTML
            </Button>
            <Button variant="outline" size="xs" onClick={handlePrintPdf}>
              <Printer className="w-3.5 h-3.5" /> Print / Save PDF
            </Button>
            <Button
              variant="primary"
              size="xs"
              disabled={exportingPdf}
              onClick={handleDownloadPdf}
            >
              <Download className="w-3.5 h-3.5" />
              {exportingPdf ? "Generating..." : "Download PDF"}
            </Button>
          </div>
        </Card>

        {exportNotice && (
          <div className="bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 rounded-xl px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
            {exportNotice}
          </div>
        )}

        {missingTokens.length > 0 && (
          <div className="bg-amber-50/90 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 rounded-xl px-4 py-2.5 text-xs text-amber-900 dark:text-amber-300 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong>{missingTokens.length} unmapped placeholder(s) in this PDF:</strong>{" "}
              <span className="font-mono text-[11px]">
                {missingTokens.map((t) => `\${${t}}`).join(", ")}
              </span>
            </div>
          </div>
        )}

        {/* A4 / Letter Document Preview — Dark Desk Surrounding White Document Sheet */}
        {viewMode === "preview" && (
          <div className="bg-paper-desk border border-slate-200/90 dark:border-[#2A2A2A] rounded-xl p-6 md:p-8 overflow-auto min-h-[660px] flex flex-col items-center gap-3">
            <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-[#FAFAFA] bg-white/90 dark:bg-[#161616]/95 backdrop-blur-xs border border-slate-200/80 dark:border-[#2A2A2A] px-3 py-1 rounded-full shadow-2xs">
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
                minHeight: `${(paperDims.h * zoom) / 100}px`,
              }}
              className="relative"
            >
              <div
                style={{
                  width: `${paperDims.w}px`,
                  height: `${paperDims.h}px`,
                  transform: `scale(${zoom / 100})`,
                  transformOrigin: "top left",
                }}
                className="bg-white shadow-xl ring-1 ring-slate-900/5 overflow-hidden rounded-xs"
              >
                <iframe
                  ref={iframeRef}
                  title={`pdf-sheet-${activeTemplate?.ActivityName}`}
                  srcDoc={previewSrcDoc}
                  className="w-full h-full border-0 bg-white"
                />
              </div>
            </div>
          </div>
        )}

        {/* Token Validation Table */}
        {viewMode === "tokens" && (
          <Card className="overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200/80 dark:border-[#2A2A2A] bg-slate-50/70 dark:bg-[#1C1C1C]/60 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800 dark:text-[#FAFAFA]">
                Template Variable Mapping ({Object.keys(resolvedTokens).length} tokens)
              </div>
              <Button variant="subtle-blue" size="xs" onClick={onAutoFillTestValues}>
                <Sparkles className="w-3 h-3" /> Populate Sample Data
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 dark:bg-[#0A0A0A]/70 text-slate-500 dark:text-[#A3A3A3] border-b border-slate-200/80 dark:border-[#2A2A2A] text-[10px] uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="py-2.5 px-4">Token</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Current Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#2A2A2A]">
                  {Object.entries(resolvedTokens).map(([tok, val]) => {
                    const isMissing = missingTokens.includes(tok);
                    return (
                      <tr
                        key={tok}
                        className="hover:bg-slate-50/70 dark:hover:bg-[#1C1C1C]/60 transition-colors"
                      >
                        <td className="py-2.5 px-4 font-mono text-slate-800 dark:text-[#FAFAFA]">
                          {`\${${tok}}`}
                        </td>
                        <td className="py-2.5 px-4">
                          {isMissing ? (
                            <Badge tone="rose">Unmapped in Workflow</Badge>
                          ) : val ? (
                            <Badge tone="emerald">Populated</Badge>
                          ) : (
                            <Badge tone="neutral">Mapped (Empty)</Badge>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700 dark:text-[#A3A3A3] max-w-md truncate">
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
          <Card className="overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200/80 dark:border-[#2A2A2A] bg-slate-50/70 dark:bg-[#1C1C1C]/60 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-[#FAFAFA] flex items-center gap-1.5">
                <Maximize2 className="w-3.5 h-3.5 text-blue-600 dark:text-white" />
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
                  <RefreshCw className="w-3 h-3" /> Reset to Uploaded JSON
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
              rows={24}
              spellCheck={false}
              className="w-full p-4 font-mono text-xs text-slate-800 dark:text-[#FAFAFA] bg-slate-50/50 dark:bg-[#0A0A0A] outline-none resize-y"
            />
          </Card>
        )}
      </div>
    </div>
  );
}
