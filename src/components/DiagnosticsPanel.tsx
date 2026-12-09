"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Download,
  FileCheck2,
  Info,
  Search,
} from "lucide-react";
import { DiagnosticIssue, ValidationReport } from "@/lib/geopermits/types";

interface DiagnosticsPanelProps {
  report: ValidationReport;
  onJumpToActivity: (activityName: string, isTemplate?: boolean) => void;
}

export function DiagnosticsPanel({ report, onJumpToActivity }: DiagnosticsPanelProps) {
  const [severityFilter, setSeverityFilter] = useState<"all" | "error" | "warning" | "info">("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [query, setQuery] = useState("");

  const filteredIssues = useMemo(() => {
    return report.issues.filter((issue) => {
      if (severityFilter !== "all" && issue.severity !== severityFilter) return false;
      if (categoryFilter !== "all" && issue.category !== categoryFilter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        const hay = `${issue.title} ${issue.message} ${issue.activityName || ""} ${issue.fieldName || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [report.issues, severityFilter, categoryFilter, query]);

  const downloadJsonReport = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${report.workflowName.replace(/[^A-Za-z0-9_-]+/g, "_")}_validation_report.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadHtmlReport = () => {
    const rows = report.issues
      .map(
        (i) => `
      <tr>
        <td style="padding:8px;border:1px solid #ddd;font-weight:bold;color:${
          i.severity === "error" ? "#b91c1c" : i.severity === "warning" ? "#b45309" : "#1d4ed8"
        }">${i.severity.toUpperCase()}</td>
        <td style="padding:8px;border:1px solid #ddd;">${i.category}</td>
        <td style="padding:8px;border:1px solid #ddd;">${i.activityName || "—"}</td>
        <td style="padding:8px;border:1px solid #ddd;">${i.fieldName || "—"}</td>
        <td style="padding:8px;border:1px solid #ddd;"><strong>${i.title}</strong><br/>${i.message}</td>
      </tr>`
      )
      .join("");

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>GeoPermits QA Report - ${report.workflowName}</title>
    <style>body{font-family:Arial,sans-serif;padding:24px;color:#111}table{border-collapse:collapse;width:100%;font-size:12px}th{background:#f1f5f9;text-align:left;padding:8px;border:1px solid #ddd}</style></head>
    <body>
      <h1>GeoPermits QA Validation Report</h1>
      <p><strong>Workflow:</strong> ${report.workflowName} | <strong>File:</strong> ${report.fileName} | <strong>Department:</strong> ${report.department}</p>
      <p><strong>Generated:</strong> ${new Date(report.generatedAt).toLocaleString()}</p>
      <p><strong>Summary:</strong> ${report.summary.errors} Errors, ${report.summary.warnings} Warnings, ${report.summary.info} Info | Activities: ${report.summary.activitiesCount} (${report.summary.reachableCount} reachable, ${report.summary.unreachableCount} unreachable) | Fields: ${report.summary.fieldsCount} | PDF Templates: ${report.summary.templatesCount}</p>
      <table><thead><tr><th>Severity</th><th>Category</th><th>Activity</th><th>Field</th><th>Details</th></tr></thead><tbody>${rows}</tbody></table>
    </body></html>`;

    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${report.workflowName.replace(/[^A-Za-z0-9_-]+/g, "_")}_validation_report.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadPdfReport = async () => {
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    let y = 16;
    doc.setFontSize(16);
    doc.text("GeoPermits QA Validation Report", 14, y);
    y += 7;
    doc.setFontSize(10);
    doc.text(`Workflow: ${report.workflowName} (${report.fileName})`, 14, y);
    y += 5;
    doc.text(
      `Errors: ${report.summary.errors} | Warnings: ${report.summary.warnings} | Info: ${report.summary.info} | Activities: ${report.summary.activitiesCount} | Fields: ${report.summary.fieldsCount}`,
      14,
      y
    );
    y += 8;

    doc.setFontSize(9);
    for (const issue of report.issues) {
      if (y > 275) {
        doc.addPage();
        y = 16;
      }
      const header = `[${issue.severity.toUpperCase()}] (${issue.category}) ${issue.title}${
        issue.activityName ? ` — ${issue.activityName}` : ""
      }`;
      const lines = doc.splitTextToSize(`${header}\n${issue.message}`, 182);
      doc.text(lines, 14, y);
      y += lines.length * 4.2 + 3;
    }

    doc.save(`${report.workflowName.replace(/[^A-Za-z0-9_-]+/g, "_")}_validation_report.pdf`);
  };

  return (
    <div className="space-y-4">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-xs text-slate-500">Errors</div>
          <div className="text-2xl font-bold text-red-600 mt-1">{report.summary.errors}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-xs text-slate-500">Warnings</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">{report.summary.warnings}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-xs text-slate-500">Activities (Reachable)</div>
          <div className="text-2xl font-bold text-slate-800 mt-1">
            {report.summary.reachableCount}/{report.summary.activitiesCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-xs text-slate-500">Total Fields</div>
          <div className="text-2xl font-bold text-slate-800 mt-1">{report.summary.fieldsCount}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-xs text-slate-500">PDF Templates</div>
          <div className="text-2xl font-bold text-[#1976d2] mt-1">{report.summary.templatesCount}</div>
        </div>
      </div>

      {/* Filters & Export Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search issues, activities, fields..."
              className="pl-8 pr-3 py-1.5 border border-slate-300 rounded text-xs w-60 outline-none focus:border-[#1976d2]"
            />
          </div>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as typeof severityFilter)}
            className="border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
          >
            <option value="all">All Severities ({report.issues.length})</option>
            <option value="error">Errors ({report.summary.errors})</option>
            <option value="warning">Warnings ({report.summary.warnings})</option>
            <option value="info">Info ({report.summary.info})</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
          >
            <option value="all">All Categories</option>
            <option value="schema">Schema & Fields</option>
            <option value="routing">Routing & Reachability</option>
            <option value="conditions">Conditions</option>
            <option value="formulas">Formulas</option>
            <option value="template">HTML / PDF Templates</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={downloadJsonReport}
            className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
          <button
            type="button"
            onClick={downloadHtmlReport}
            className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export HTML
          </button>
          <button
            type="button"
            onClick={downloadPdfReport}
            className="px-3 py-1.5 rounded bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Download PDF Report
          </button>
        </div>
      </div>

      {/* Issue List */}
      <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100 overflow-hidden">
        {filteredIssues.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <FileCheck2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <div className="text-sm font-semibold text-slate-800">No Matching Diagnostics</div>
            <p className="text-xs text-slate-500">
              {report.issues.length === 0
                ? "This workflow JSON passed all validation checks cleanly."
                : "Adjust your filters or search query to view other diagnostics."}
            </p>
          </div>
        ) : (
          filteredIssues.map((issue: DiagnosticIssue) => (
            <div key={issue.id} className="p-4 hover:bg-slate-50/70 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                {issue.severity === "error" ? (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                ) : issue.severity === "warning" ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                )}

                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900">{issue.title}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] uppercase font-medium">
                      {issue.category}
                    </span>
                    {issue.activityName && (
                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-[#1976d2] text-[10px] font-medium">
                        {issue.activityName}
                      </span>
                    )}
                    {issue.fieldName && (
                      <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-mono text-[10px]">
                        {issue.fieldName}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">{issue.message}</p>
                  {issue.details && (
                    <div className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-1 rounded break-all">
                      {issue.details}
                    </div>
                  )}
                </div>
              </div>

              {issue.activityName && (
                <button
                  type="button"
                  onClick={() => onJumpToActivity(issue.activityName!, issue.category === "template")}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-medium text-[#1976d2] cursor-pointer"
                >
                  Inspect <ArrowUpRight className="w-3 h-3" />
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
