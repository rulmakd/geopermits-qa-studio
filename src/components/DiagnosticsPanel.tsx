"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileCheck2,
  Info,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { DiagnosticIssue, ValidationReport } from "@/lib/geopermits/types";
import { Badge, Button, Card, INPUT_FIELD_CLASS, SELECT_FIELD_CLASS } from "./ui/Primitives";

interface DiagnosticsPanelProps {
  report: ValidationReport;
  onJumpToActivity: (activityName: string, isTemplate?: boolean) => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  schema: "Schema & Required Fields",
  routing: "Routing & Reachability",
  conditions: "Conditional Visibility & Logic",
  formulas: "Formulas & Calculations",
  template: "HTML / PDF Templates",
};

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
        const hay =
          `${issue.title} ${issue.message} ${issue.activityName || ""} ${issue.fieldName || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [report.issues, severityFilter, categoryFilter, query]);

  const groupedByCategory = useMemo(() => {
    const map = new Map<string, DiagnosticIssue[]>();
    for (const issue of filteredIssues) {
      const list = map.get(issue.category) || [];
      list.push(issue);
      map.set(issue.category, list);
    }
    return Array.from(map.entries());
  }, [filteredIssues]);

  const overallStatus: "pass" | "warn" | "fail" =
    report.summary.errors > 0 ? "fail" : report.summary.warnings > 0 ? "warn" : "pass";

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
      {/* Pass/Fail Status Banner */}
      <Card
        className={`p-4 flex flex-wrap items-center justify-between gap-3 ${
          overallStatus === "fail"
            ? "border-rose-200 dark:border-rose-500/40 bg-rose-50/40 dark:bg-rose-500/10"
            : overallStatus === "warn"
            ? "border-amber-200 dark:border-amber-500/40 bg-amber-50/40 dark:bg-amber-500/10"
            : "border-emerald-200 dark:border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-500/10"
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              overallStatus === "fail"
                ? "bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400"
                : overallStatus === "warn"
                ? "bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400"
                : "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {overallStatus === "fail" ? (
              <XCircle className="w-5 h-5" />
            ) : overallStatus === "warn" ? (
              <ShieldAlert className="w-5 h-5" />
            ) : (
              <ShieldCheck className="w-5 h-5" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-[#FAFAFA]">
                {overallStatus === "fail"
                  ? "QA Audit Failed — Action Required"
                  : overallStatus === "warn"
                  ? "QA Audit Passed with Warnings"
                  : "QA Audit Passed"}
              </h2>
              <Badge
                tone={
                  overallStatus === "fail"
                    ? "rose"
                    : overallStatus === "warn"
                    ? "amber"
                    : "emerald"
                }
              >
                {overallStatus === "fail"
                  ? "FAIL"
                  : overallStatus === "warn"
                  ? "PASS (WARNINGS)"
                  : "PASS"}
              </Badge>
            </div>
            <p className="text-xs text-slate-600 dark:text-[#A3A3A3] mt-0.5">
              Audited{" "}
              <strong className="text-slate-800 dark:text-[#FAFAFA]">
                {report.workflowName}
              </strong>{" "}
              ({report.fileName}) · {report.summary.errors} error(s), {report.summary.warnings}{" "}
              warning(s), {report.summary.info} info note(s)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="xs" onClick={downloadJsonReport}>
            <Download className="w-3.5 h-3.5" /> JSON
          </Button>
          <Button variant="outline" size="xs" onClick={downloadHtmlReport}>
            <Download className="w-3.5 h-3.5" /> HTML
          </Button>
          <Button variant="primary" size="xs" onClick={downloadPdfReport}>
            <Download className="w-3.5 h-3.5" /> PDF Report
          </Button>
        </div>
      </Card>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card className="p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-[#A3A3A3]">
            <span>Errors</span>
            {report.summary.errors === 0 ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <XCircle className="w-3.5 h-3.5 text-rose-500" />
            )}
          </div>
          <div
            className={`text-2xl font-bold tabular-nums mt-1 ${
              report.summary.errors > 0
                ? "text-rose-600 dark:text-rose-400"
                : "text-slate-900 dark:text-[#FAFAFA]"
            }`}
          >
            {report.summary.errors}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-[#A3A3A3]">
            <span>Warnings</span>
            {report.summary.warnings === 0 ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
            )}
          </div>
          <div
            className={`text-2xl font-bold tabular-nums mt-1 ${
              report.summary.warnings > 0
                ? "text-amber-600 dark:text-amber-400"
                : "text-slate-900 dark:text-[#FAFAFA]"
            }`}
          >
            {report.summary.warnings}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-[#A3A3A3]">
            Reachable Steps
          </div>
          <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-[#FAFAFA] mt-1">
            {report.summary.reachableCount}
            <span className="text-sm font-medium text-slate-400 dark:text-[#737373]">
              /{report.summary.activitiesCount}
            </span>
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-[#A3A3A3]">
            Total Fields
          </div>
          <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-[#FAFAFA] mt-1">
            {report.summary.fieldsCount}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-[#A3A3A3]">
            PDF Templates
          </div>
          <div className="text-2xl font-bold tabular-nums text-blue-600 dark:text-white mt-1">
            {report.summary.templatesCount}
          </div>
        </Card>
      </div>

      {/* Filters Toolbar */}
      <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#737373] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search issues, activities, fields..."
              className={`pl-8 pr-3 py-1.5 rounded-lg text-xs w-60 ${INPUT_FIELD_CLASS}`}
            />
          </div>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as typeof severityFilter)}
            className={`rounded-lg px-2.5 py-1.5 text-xs ${SELECT_FIELD_CLASS}`}
          >
            <option value="all">All Severities ({report.issues.length})</option>
            <option value="error">Errors ({report.summary.errors})</option>
            <option value="warning">Warnings ({report.summary.warnings})</option>
            <option value="info">Info ({report.summary.info})</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className={`rounded-lg px-2.5 py-1.5 text-xs ${SELECT_FIELD_CLASS}`}
          >
            <option value="all">All Categories</option>
            <option value="schema">Schema &amp; Fields</option>
            <option value="routing">Routing &amp; Reachability</option>
            <option value="conditions">Conditions</option>
            <option value="formulas">Formulas</option>
            <option value="template">HTML / PDF Templates</option>
          </select>
        </div>

        <span className="text-xs text-slate-500 dark:text-[#A3A3A3] tabular-nums">
          Showing {filteredIssues.length} of {report.issues.length} diagnostic(s)
        </span>
      </Card>

      {/* Organized Diagnostic Cards by Category */}
      {filteredIssues.length === 0 ? (
        <Card className="p-12 text-center space-y-2">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <FileCheck2 className="w-5 h-5" />
          </div>
          <div className="text-sm font-semibold text-slate-900 dark:text-[#FAFAFA]">
            No Matching Diagnostics
          </div>
          <p className="text-xs text-slate-500 dark:text-[#A3A3A3] max-w-md mx-auto">
            {report.issues.length === 0
              ? "This workflow JSON passed all validation checks cleanly."
              : "Adjust your filters or search query to view other diagnostics."}
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {groupedByCategory.map(([category, issues]) => (
            <Card key={category} className="overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50/80 dark:bg-[#1C1C1C]/60 border-b border-slate-200/80 dark:border-[#2A2A2A] flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-[#FAFAFA]">
                  {CATEGORY_LABELS[category] || category}
                </h3>
                <Badge tone="neutral">{issues.length}</Badge>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-[#2A2A2A]">
                {issues.map((issue: DiagnosticIssue) => (
                  <div
                    key={issue.id}
                    className="p-4 hover:bg-slate-50/70 dark:hover:bg-[#1C1C1C]/50 transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {issue.severity === "error" ? (
                        <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      ) : issue.severity === "warning" ? (
                        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      ) : (
                        <Info className="w-4 h-4 text-blue-600 dark:text-white shrink-0 mt-0.5" />
                      )}

                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-900 dark:text-[#FAFAFA]">
                            {issue.title}
                          </span>
                          <Badge
                            tone={
                              issue.severity === "error"
                                ? "rose"
                                : issue.severity === "warning"
                                ? "amber"
                                : "blue"
                            }
                          >
                            {issue.severity.toUpperCase()}
                          </Badge>
                          {issue.activityName && (
                            <Badge tone="blue">{issue.activityName}</Badge>
                          )}
                          {issue.fieldName && (
                            <span className="px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-white/10 text-indigo-700 dark:text-neutral-200 font-mono text-[10px]">
                              {issue.fieldName}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-[#A3A3A3] leading-relaxed">
                          {issue.message}
                        </p>
                        {issue.details && (
                          <div className="text-[11px] font-mono text-slate-600 dark:text-[#A3A3A3] bg-slate-100/80 dark:bg-[#0A0A0A] border border-slate-200/70 dark:border-[#2A2A2A] px-2.5 py-1.5 rounded-lg break-all">
                            {issue.details}
                          </div>
                        )}
                      </div>
                    </div>

                    {issue.activityName && (
                      <Button
                        variant="outline"
                        size="xs"
                        className="shrink-0"
                        onClick={() =>
                          onJumpToActivity(issue.activityName!, issue.category === "template")
                        }
                      >
                        Inspect <ArrowUpRight className="w-3 h-3 text-blue-600 dark:text-white" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
