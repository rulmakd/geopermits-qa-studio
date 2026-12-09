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
  Sparkles,
} from "lucide-react";
import {
  evaluateFormulaOutputs,
  renderMigrationHTML,
} from "@/lib/geopermits/evaluator";
import { FormValues, WorkflowActivity, WorkflowDefinition } from "@/lib/geopermits/types";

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
            i === idx ? { ...item, status: "ok", width: img.naturalWidth, height: img.naturalHeight } : item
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

  // Build srcDoc with optional margin/page-break guide CSS
  const previewSrcDoc = useMemo(() => {
    const guideCss = showGuides
      ? `<style data-qa-guides>
          html, body { background: #fff; }
          @media screen {
            body::after {
              content: "";
              position: fixed;
              inset: 8mm;
              border: 1px dashed rgba(25, 118, 210, 0.35);
              pointer-events: none;
              z-index: 9999;
            }
          }
        </style>`
      : "";

    if (/<html/i.test(renderedHtml)) {
      if (/<\/head>/i.test(renderedHtml)) {
        return renderedHtml.replace(/<\/head>/i, `${guideCss}</head>`);
      }
      return `${guideCss}${renderedHtml}`;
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

      // Render inside a temporary hidden container or iframe body
      const container = document.createElement("div");
      container.style.position = "fixed";
      container.style.left = "-99999px";
      container.style.top = "0";
      container.style.width = `${paperDims.w}px`;
      container.style.background = "#ffffff";
      container.style.padding = "0";

      // Extract styles & body from renderedHtml so CSS applies accurately
      const styleTags = (renderedHtml.match(/<style[\s\S]*?<\/style>/gi) || []).join("\n");
      const bodyMatch = renderedHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
      const innerBody = bodyMatch ? bodyMatch[1] : renderedHtml.replace(/<\/?(html|head|!DOCTYPE)[^>]*>/gi, "");

      container.innerHTML = `${styleTags}<div style="width:${paperDims.w}px;background:#fff;padding:12px;">${innerBody}</div>`;
      document.body.appendChild(container);

      // Set crossOrigin on images to attempt clean CORS capture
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
        // Retry without external remote images if CORS blocked canvas tainting
        imgs.forEach((img) => {
          if (!img.src.startsWith("data:")) {
            const placeholder = document.createElement("div");
            placeholder.textContent = "[External Logo - Use Print/Save PDF for CORS-restricted images]";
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
      <div className="bg-white rounded-lg border border-slate-200 p-10 text-center space-y-2">
        <FileText className="w-10 h-10 text-slate-400 mx-auto" />
        <h3 className="text-base font-semibold text-slate-800">No PDF Templates Found</h3>
        <p className="text-xs text-slate-500">
          This uploaded workflow JSON does not contain any activities with MigrationHTMLTemplate.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left Sidebar: Template Selector & Health Summary */}
      <div className="lg:col-span-3 space-y-3">
        <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-2">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Application PDFs ({templates.length})
            </h3>
            <button
              type="button"
              onClick={onAutoFillTestValues}
              className="inline-flex items-center gap-1 text-[11px] text-[#1976d2] hover:underline font-medium cursor-pointer"
            >
              <Sparkles className="w-3 h-3" /> Fill Sample Data
            </button>
          </div>

          <div className="space-y-1.5">
            {templates.map((tpl) => {
              const isSel = tpl.ActivityName === activeTemplate?.ActivityName;
              const tplCheck = renderMigrationHTML(
                editedTemplates[tpl.ActivityName] ?? tpl.MigrationHTMLTemplate ?? "",
                workflow,
                values
              );
              return (
                <button
                  key={tpl.ActivityName}
                  type="button"
                  onClick={() => setSelectedName(tpl.ActivityName)}
                  className={`w-full text-left p-2.5 rounded-md border transition-colors cursor-pointer ${
                    isSel
                      ? "bg-blue-50 border-[#1976d2] text-slate-900"
                      : "bg-white border-slate-200 hover:bg-slate-50 text-slate-700"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold leading-snug">{tpl.ActivityName}</span>
                    {tplCheck.missingTokens.length > 0 ? (
                      <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-medium">
                        {tplCheck.missingTokens.length} unmapped
                      </span>
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-500">
                    <span>{tpl.VisibleToApplicant ? "Applicant Visible" : "Internal / Stage PDF"}</span>
                    <span>•</span>
                    <span>{Math.round((tpl.MigrationHTMLTemplate?.length || 0) / 1024 * 10) / 10} KB</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Logo & Layout Checks Card */}
        <div className="bg-white rounded-lg border border-slate-200 p-3.5 space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600 flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-[#1976d2]" /> Logos, Headers & Formatting
          </h4>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">@page CSS rule</span>
              {/@page\b/i.test(rawHtml) ? (
                <span className="text-emerald-700 font-medium">Present</span>
              ) : (
                <span className="text-amber-700 font-medium">Not defined</span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Header / Dept block</span>
              {/header|dept-title|title-section/i.test(rawHtml) ? (
                <span className="text-emerald-700 font-medium">Detected</span>
              ) : (
                <span className="text-slate-500">Plain / None</span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Footer / Notes block</span>
              {/footer|warning-section|bottom-grid/i.test(rawHtml) ? (
                <span className="text-emerald-700 font-medium">Detected</span>
              ) : (
                <span className="text-slate-500">None detected</span>
              )}
            </div>
          </div>

          {imageAudits.length > 0 ? (
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="text-[11px] font-medium text-slate-600">Embedded Images ({imageAudits.length}):</div>
              {imageAudits.map((img, i) => (
                <div key={i} className="bg-slate-50 border border-slate-200 rounded p-2 text-[11px] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700">Image #{i + 1}</span>
                    {img.status === "ok" ? (
                      <span className="text-emerald-700 font-medium">
                        Loaded ({img.width}×{img.height})
                      </span>
                    ) : img.status === "error" ? (
                      <span className="text-red-600 font-medium">Failed to Load</span>
                    ) : (
                      <span className="text-slate-400">Checking...</span>
                    )}
                  </div>
                  {img.sasExpiry && (
                    <div className="text-[10px] text-slate-500">SAS Expiry: {img.sasExpiry}</div>
                  )}
                  <div className="text-[10px] text-slate-400 truncate" title={img.src}>
                    {img.src}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
              No &lt;img&gt; logo found in this template.
            </div>
          )}
        </div>
      </div>

      {/* Main Preview & Inspector Area */}
      <div className="lg:col-span-9 space-y-3">
        {/* Toolbar */}
        <div className="bg-white rounded-lg border border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded border border-slate-300 overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => setViewMode("preview")}
                className={`px-3 py-1.5 inline-flex items-center gap-1.5 cursor-pointer ${
                  viewMode === "preview" ? "bg-[#1976d2] text-white font-medium" : "bg-white text-slate-700"
                }`}
              >
                <Eye className="w-3.5 h-3.5" /> Preview
              </button>
              <button
                type="button"
                onClick={() => setViewMode("tokens")}
                className={`px-3 py-1.5 inline-flex items-center gap-1.5 cursor-pointer ${
                  viewMode === "tokens" ? "bg-[#1976d2] text-white font-medium" : "bg-white text-slate-700"
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" /> Tokens ({Object.keys(resolvedTokens).length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode("source")}
                className={`px-3 py-1.5 inline-flex items-center gap-1.5 cursor-pointer ${
                  viewMode === "source" ? "bg-[#1976d2] text-white font-medium" : "bg-white text-slate-700"
                }`}
              >
                <Code2 className="w-3.5 h-3.5" /> HTML/CSS
              </button>
            </div>

            {viewMode === "preview" && (
              <>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(e.target.value as "A4" | "Letter")}
                  className="border border-slate-300 rounded px-2 py-1 text-xs bg-white text-slate-700"
                >
                  <option value="A4">A4 (210×297mm)</option>
                  <option value="Letter">Letter (8.5×11in)</option>
                </select>
                <select
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as "portrait" | "landscape")}
                  className="border border-slate-300 rounded px-2 py-1 text-xs bg-white text-slate-700"
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
                <select
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="border border-slate-300 rounded px-2 py-1 text-xs bg-white text-slate-700"
                >
                  <option value={65}>65%</option>
                  <option value={85}>85%</option>
                  <option value={100}>100%</option>
                  <option value={115}>115%</option>
                </select>
                <button
                  type="button"
                  onClick={() => setShowGuides((v) => !v)}
                  className={`px-2.5 py-1 rounded border text-xs inline-flex items-center gap-1 cursor-pointer ${
                    showGuides
                      ? "bg-blue-50 border-[#1976d2] text-[#1976d2]"
                      : "bg-white border-slate-300 text-slate-600"
                  }`}
                >
                  <Ruler className="w-3.5 h-3.5" /> Margin Guides
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> HTML
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print / Save PDF
            </button>
            <button
              type="button"
              disabled={exportingPdf}
              onClick={handleDownloadPdf}
              className="px-3.5 py-1.5 rounded bg-[#1976d2] hover:bg-[#1565c0] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {exportingPdf ? "Generating PDF..." : "Download PDF"}
            </button>
          </div>
        </div>

        {exportNotice && (
          <div className="bg-amber-50 border border-amber-200 rounded-md px-4 py-2 text-xs text-amber-800">
            {exportNotice}
          </div>
        )}

        {missingTokens.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-md px-4 py-2.5 text-xs text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>{missingTokens.length} unmapped placeholder(s) in this PDF:</strong>{" "}
              <span className="font-mono">{missingTokens.map((t) => `\${${t}}`).join(", ")}</span>
            </div>
          </div>
        )}

        {/* Content Pane */}
        {viewMode === "preview" && (
          <div className="bg-slate-200/80 border border-slate-300 rounded-lg p-6 overflow-auto min-h-[650px] flex justify-center">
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
                className="bg-white shadow-lg border border-slate-300 overflow-hidden"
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

        {viewMode === "tokens" && (
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-700">
                Template Variable Mapping ({Object.keys(resolvedTokens).length} tokens)
              </div>
              <button
                type="button"
                onClick={onAutoFillTestValues}
                className="text-xs text-[#1976d2] hover:underline font-medium cursor-pointer"
              >
                Populate Empty Tokens with Sample Data
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-100 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3">Token</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Current Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {Object.entries(resolvedTokens).map(([tok, val]) => {
                    const isMissing = missingTokens.includes(tok);
                    return (
                      <tr key={tok} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-mono text-slate-800">{`\${${tok}}`}</td>
                        <td className="py-2 px-3">
                          {isMissing ? (
                            <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 font-medium">
                              Unmapped in Workflow
                            </span>
                          ) : val ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 font-medium">
                              Populated
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                              Mapped (Empty)
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-slate-700 max-w-md truncate">{val || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {viewMode === "source" && activeTemplate && (
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Maximize2 className="w-3.5 h-3.5 text-[#1976d2]" />
                Live MigrationHTMLTemplate Editor (Test fixes in real-time)
              </span>
              {editedTemplates[activeTemplate.ActivityName] !== undefined && (
                <button
                  type="button"
                  onClick={() =>
                    setEditedTemplates((prev) => {
                      const next = { ...prev };
                      delete next[activeTemplate.ActivityName];
                      return next;
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Reset to Uploaded JSON
                </button>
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
              className="w-full p-4 font-mono text-xs text-slate-800 bg-slate-50 outline-none resize-y"
            />
          </div>
        )}
      </div>
    </div>
  );
}
