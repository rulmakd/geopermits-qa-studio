"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FileText,
  Filter,
  Search,
  Sparkles,
} from "lucide-react";
import {
  computeEstimatedFee,
  flattenActivityFields,
  isFieldVisible,
  resolveNextActivity,
  validateActivityFields,
  valueToString,
} from "@/lib/geopermits/evaluator";
import { FormValue, FormValues, WorkflowActivity, WorkflowDefinition } from "@/lib/geopermits/types";
import {
  CallWorkflowView,
  EmailActivityView,
  GenerateAppNumberView,
  ParcelSearchView,
  PaymentActivityView,
  PrintTemplateInlineView,
  RequireUserView,
  SignoffActivityView,
} from "./ActivityRenderers";
import { FormFieldRenderer } from "./FormFieldRenderer";

interface SingleScreenFormProps {
  workflow: WorkflowDefinition;
  values: FormValues;
  applicationNumber: string;
  onChange: (name: string, value: FormValue, isManualCalcEdit?: boolean) => void;
  onBulkChange: (patch: FormValues) => void;
  onAutoFillAll: () => void;
  onResetAll: () => void;
  onSubmitApplication: () => void;
  onOpenPdfCenter: (activityName?: string) => void;
}

type SectionScope = "forms-and-inputs" | "applicant" | "all";

export function SingleScreenForm({
  workflow,
  values,
  applicationNumber,
  onChange,
  onBulkChange,
  onAutoFillAll,
  onResetAll,
  onSubmitApplication,
  onOpenPdfCenter,
}: SingleScreenFormProps) {
  const [scope, setScope] = useState<SectionScope>("forms-and-inputs");
  const [activePathOnly, setActivePathOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [validatedSummary, setValidatedSummary] = useState<{
    checked: boolean;
    errorCount: number;
    sectionErrors: { activityName: string; count: number }[];
  } | null>(null);

  const activities = workflow.Activities || [];
  const estimatedFee = useMemo(() => computeEstimatedFee(workflow, values), [workflow, values]);

  // Trace currently active route path from Activities[0] based on current values
  const activePathSet = useMemo(() => {
    const visited = new Set<string>();
    let curr: WorkflowActivity | undefined = activities[0];
    let guard = 0;
    while (curr && guard < activities.length + 5) {
      guard++;
      if (visited.has(curr.ActivityName)) break;
      visited.add(curr.ActivityName);
      const res = resolveNextActivity(workflow, curr, values);
      curr = res.nextActivity || undefined;
    }
    return visited;
  }, [activities, workflow, values]);

  const displayedActivities = useMemo(() => {
    return activities.filter((act) => {
      const t = (act.Type || "form").toLowerCase();

      if (scope === "forms-and-inputs") {
        const isInputStep =
          t === "form" ||
          t === "parcelsearch" ||
          t === "required-user" ||
          t === "signoff" ||
          t === "payment" ||
          t === "generate-application-number" ||
          t === "printtemplate";
        if (!isInputStep) return false;
      } else if (scope === "applicant") {
        if (act.VisibleToApplicant === false) return false;
        if (act.RoleName && act.VisibleToApplicant !== true) return false;
        if (t === "email" || t === "callworkflow" || t === "end") return false;
      }

      if (activePathOnly && !activePathSet.has(act.ActivityName)) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = act.ActivityName.toLowerCase().includes(q);
        const matchField = flattenActivityFields(act.Fields).some(
          (f) =>
            (f.Label || "").toLowerCase().includes(q) ||
            (f.Name || "").toLowerCase().includes(q)
        );
        if (!matchName && !matchField) return false;
      }

      return true;
    });
  }, [activities, scope, activePathOnly, activePathSet, searchQuery]);

  const toggleCollapse = (name: string) => {
    setCollapsedMap((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  const setAllCollapsed = (collapsed: boolean) => {
    const next: Record<string, boolean> = {};
    for (const act of displayedActivities) {
      next[act.ActivityName] = collapsed;
    }
    setCollapsedMap(next);
  };

  const handleValidateAll = () => {
    const combinedErrors: Record<string, string> = {};
    const sectionErrors: { activityName: string; count: number }[] = [];

    for (const act of displayedActivities) {
      const t = (act.Type || "form").toLowerCase();
      if (t !== "form") continue;
      const errs = validateActivityFields(act, values);
      const count = Object.keys(errs).length;
      if (count > 0) {
        Object.assign(combinedErrors, errs);
        sectionErrors.push({ activityName: act.ActivityName, count });
        // Automatically expand sections that have errors
        setCollapsedMap((prev) => ({ ...prev, [act.ActivityName]: false }));
      }
    }

    setValidationErrors(combinedErrors);
    setValidatedSummary({
      checked: true,
      errorCount: Object.keys(combinedErrors).length,
      sectionErrors,
    });
    return Object.keys(combinedErrors).length === 0;
  };

  const handleSubmitFull = () => {
    const ok = handleValidateAll();
    if (ok) {
      onSubmitApplication();
    }
  };

  const scrollToSection = (activityName: string) => {
    setCollapsedMap((prev) => ({ ...prev, [activityName]: false }));
    const id = `sec-${activityName.replace(/[^A-Za-z0-9_-]/g, "_")}`;
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="space-y-4">
      {/* Sticky Top Control Bar */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-xs p-4 space-y-3 sticky top-16 z-20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold text-slate-900">
                {workflow.WorkflowDescription || "Permit Application"} — Full Single-Screen Form
              </h1>
              <span className="px-2 py-0.5 rounded bg-blue-50 text-[#1976d2] text-xs font-medium">
                App # {applicationNumber}
              </span>
              {values["GENERATED_APPLICATION_NUMBER"] && (
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-xs font-medium">
                  Permit # {valueToString(values["GENERATED_APPLICATION_NUMBER"])}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              All {displayedActivities.length} matching sections rendered on one page — fill, validate, calculate fees, and preview PDFs without clicking Next step-by-step.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="bg-slate-50 border border-slate-200 rounded px-3 py-1.5 text-xs">
              Estimated Total: <strong className="text-slate-900">${estimatedFee.toFixed(2)}</strong>
            </div>
            <button
              type="button"
              onClick={() => {
                setValidationErrors({});
                setValidatedSummary(null);
                onAutoFillAll();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-semibold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" /> Auto-Fill All
            </button>
            <button
              type="button"
              onClick={handleValidateAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1976d2]" /> Validate All
            </button>
            <button
              type="button"
              onClick={() => onOpenPdfCenter()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-semibold cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> Preview PDFs
            </button>
          </div>
        </div>

        {/* Filter & Search Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search sections or field labels..."
                className="pl-8 pr-3 py-1 border border-slate-300 rounded text-xs w-60 outline-none focus:border-[#1976d2]"
              />
            </div>

            <div className="inline-flex rounded border border-slate-300 bg-white overflow-hidden text-[11px]">
              <button
                type="button"
                onClick={() => setScope("forms-and-inputs")}
                className={`px-2.5 py-1 cursor-pointer ${
                  scope === "forms-and-inputs"
                    ? "bg-[#1976d2] text-white font-medium"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                Input &amp; PDF Sections
              </button>
              <button
                type="button"
                onClick={() => setScope("applicant")}
                className={`px-2.5 py-1 cursor-pointer ${
                  scope === "applicant"
                    ? "bg-[#1976d2] text-white font-medium"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                Applicant Only
              </button>
              <button
                type="button"
                onClick={() => setScope("all")}
                className={`px-2.5 py-1 cursor-pointer ${
                  scope === "all"
                    ? "bg-[#1976d2] text-white font-medium"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                All ({activities.length})
              </button>
            </div>

            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 px-2.5 py-1 border border-slate-200 rounded bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                checked={activePathOnly}
                onChange={(e) => setActivePathOnly(e.target.checked)}
                className="w-3.5 h-3.5 rounded text-[#1976d2]"
              />
              <Filter className="w-3 h-3 text-slate-500" />
              Active Route Path Only
            </label>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setAllCollapsed(false)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
            >
              <ChevronsUpDown className="w-3.5 h-3.5" /> Expand All
            </button>
            <button
              type="button"
              onClick={() => setAllCollapsed(true)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
            >
              <ChevronsDownUp className="w-3.5 h-3.5" /> Collapse All
            </button>
          </div>
        </div>

        {/* Validation Result Banner */}
        {validatedSummary && (
          <div
            className={`rounded-md px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
              validatedSummary.errorCount === 0
                ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                : "bg-red-50 border border-red-200 text-red-800"
            }`}
          >
            {validatedSummary.errorCount === 0 ? (
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                All visible required fields across {displayedActivities.length} sections passed validation!
              </div>
            ) : (
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertCircle className="w-4 h-4 text-red-600" />
                  Found {validatedSummary.errorCount} validation error(s) in {validatedSummary.sectionErrors.length} section(s):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {validatedSummary.sectionErrors.map((se) => (
                    <button
                      key={se.activityName}
                      type="button"
                      onClick={() => scrollToSection(se.activityName)}
                      className="px-2 py-0.5 rounded bg-white border border-red-200 text-red-700 hover:bg-red-100 cursor-pointer"
                    >
                      {se.activityName} ({se.count})
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Two-Column Body: Sticky Section Outline + Single-Screen Stacked Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Quick Jump Outline */}
        <aside className="hidden lg:block lg:col-span-3 bg-white rounded-lg border border-slate-200 p-3 sticky top-56 max-h-[calc(100vh-250px)] overflow-y-auto space-y-1">
          <div className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Sections ({displayedActivities.length})
          </div>
          {displayedActivities.map((act, idx) => {
            const onActivePath = activePathSet.has(act.ActivityName);
            const hasErr = validatedSummary?.sectionErrors.some(
              (se) => se.activityName === act.ActivityName
            );
            return (
              <button
                key={`${act.ActivityName}-${idx}`}
                type="button"
                onClick={() => scrollToSection(act.ActivityName)}
                className={`w-full text-left px-2.5 py-1.5 rounded text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  hasErr
                    ? "bg-red-50 text-red-700 font-medium"
                    : "hover:bg-slate-50 text-slate-700"
                }`}
              >
                <span className="truncate">
                  {idx + 1}. {act.ActivityName}
                </span>
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    onActivePath ? "bg-emerald-500" : "bg-slate-300"
                  }`}
                  title={onActivePath ? "On active route path" : "Conditional / alternate branch"}
                />
              </button>
            );
          })}
        </aside>

        {/* All Sections Stacked on One Screen */}
        <div className="lg:col-span-9 space-y-4">
          {displayedActivities.map((act, idx) => {
            const t = (act.Type || "form").toLowerCase();
            const isCollapsed = Boolean(collapsedMap[act.ActivityName]);
            const onActivePath = activePathSet.has(act.ActivityName);
            const visibleFields = (act.Fields || []).filter((f) => isFieldVisible(f, values));
            const secId = `sec-${act.ActivityName.replace(/[^A-Za-z0-9_-]/g, "_")}`;
            const sectionErrCount = flattenActivityFields(act.Fields).filter(
              (f) => validationErrors[f.Name]
            ).length;

            return (
              <section
                id={secId}
                key={`${act.ActivityName}-${idx}`}
                className={`bg-white rounded-lg border shadow-xs overflow-hidden scroll-mt-52 ${
                  sectionErrCount > 0 ? "border-red-300" : "border-slate-200"
                }`}
              >
                {/* Section Header */}
                <button
                  type="button"
                  onClick={() => toggleCollapse(act.ActivityName)}
                  className="w-full px-5 py-3.5 bg-slate-50/80 hover:bg-slate-100/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                    <span className="w-6 h-6 rounded-full bg-[#1976d2] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">{act.ActivityName}</h2>
                      {act.Description && (
                        <p className="text-[11px] text-slate-500">{act.Description}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {sectionErrCount > 0 && (
                      <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-semibold">
                        {sectionErrCount} required
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                        onActivePath
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {onActivePath ? "Active Path" : "Alternate Branch"}
                    </span>
                    {act.RoleName && (
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px]">
                        {act.RoleName}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-slate-200/80 text-slate-700 font-mono text-[10px]">
                      {act.Type || "form"}
                    </span>
                  </div>
                </button>

                {/* Section Body */}
                {!isCollapsed && (
                  <div className="p-5 md:p-6 space-y-5">
                    {t === "parcelsearch" ? (
                      <ParcelSearchView activity={act} values={values} onBulkChange={onBulkChange} />
                    ) : t === "required-user" ? (
                      <RequireUserView activity={act} values={values} onBulkChange={onBulkChange} />
                    ) : t === "printtemplate" ? (
                      <PrintTemplateInlineView
                        activity={act}
                        workflow={workflow}
                        values={values}
                        onOpenPdfCenter={(name) => onOpenPdfCenter(name)}
                      />
                    ) : t === "email" ? (
                      <EmailActivityView activity={act} values={values} />
                    ) : t === "signoff" ? (
                      <SignoffActivityView
                        activity={act}
                        values={values}
                        onBulkChange={onBulkChange}
                      />
                    ) : t === "payment" ? (
                      <PaymentActivityView
                        workflow={workflow}
                        values={values}
                        onBulkChange={onBulkChange}
                      />
                    ) : t === "generate-application-number" ? (
                      <GenerateAppNumberView
                        workflow={workflow}
                        values={values}
                        onBulkChange={onBulkChange}
                      />
                    ) : t === "callworkflow" ? (
                      <CallWorkflowView activity={act} />
                    ) : t === "end" || t === "complete" || t === "optional-complete" ? (
                      <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded p-4">
                        Terminal activity: <strong>{act.ActivityName}</strong>
                        {act.Description ? ` — ${act.Description}` : ""}
                      </div>
                    ) : visibleFields.length === 0 ? (
                      <div className="text-xs text-slate-400 italic py-2">
                        No visible fields in this section (hidden by current conditions or empty).
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {act.HelpText && <p className="text-xs text-slate-600">{act.HelpText}</p>}
                        {visibleFields.map((field) => (
                          <FormFieldRenderer
                            key={field.Name}
                            field={field}
                            values={values}
                            errors={validationErrors}
                            onChange={onChange}
                            onBulkChange={onBulkChange}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}

          {displayedActivities.length === 0 && (
            <div className="bg-white rounded-lg border border-slate-200 p-10 text-center text-xs text-slate-500">
              No sections match your current filters. Switch scope to &quot;All&quot; or clear the search filter.
            </div>
          )}

          {/* Bottom Action Bar */}
          <div className="bg-white rounded-lg border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setValidationErrors({});
                setValidatedSummary(null);
                onResetAll();
              }}
              className="px-4 py-2 rounded bg-[#e0e0e0] hover:bg-[#d5d5d5] text-slate-800 text-xs font-semibold uppercase cursor-pointer"
            >
              Reset All Fields
            </button>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleValidateAll}
                className="px-4 py-2 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold uppercase cursor-pointer"
              >
                Validate Full Form
              </button>
              <button
                type="button"
                onClick={() => onOpenPdfCenter()}
                className="px-4 py-2 rounded border border-[#1976d2] text-[#1976d2] hover:bg-blue-50 text-xs font-semibold uppercase cursor-pointer"
              >
                Generate &amp; Preview PDFs
              </button>
              <button
                type="button"
                onClick={handleSubmitFull}
                className="px-5 py-2 rounded bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-semibold uppercase shadow-xs cursor-pointer"
              >
                Submit Application
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
