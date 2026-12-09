"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Circle,
  CircleDot,
  FileText,
  Filter,
  RotateCcw,
  Search,
  Sparkles,
} from "lucide-react";
import {
  computeEstimatedFee,
  flattenActivityFields,
  isFieldRequired,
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
import { Badge, Button, Card, SegmentedControl } from "./ui/Primitives";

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
type ActivityStatus = "error" | "completed" | "active" | "pending";

function hasMeaningfulValue(val: FormValue): boolean {
  if (val === null || val === undefined) return false;
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === "object") return "name" in val && Boolean(val.name);
  return String(val).trim() !== "";
}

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
  const [focusedSection, setFocusedSection] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [validatedSummary, setValidatedSummary] = useState<{
    checked: boolean;
    errorCount: number;
    sectionErrors: { activityName: string; count: number }[];
  } | null>(null);

  const activities = workflow.Activities || [];
  const estimatedFee = useMemo(() => computeEstimatedFee(workflow, values), [workflow, values]);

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

  const getActivityStatus = (act: WorkflowActivity, sectionErrCount: number): ActivityStatus => {
    if (sectionErrCount > 0) return "error";
    const t = (act.Type || "form").toLowerCase();
    const onActivePath = activePathSet.has(act.ActivityName);

    if (t === "parcelsearch" && hasMeaningfulValue(values["PARCEL_SEARCH_ParcelID"])) {
      return "completed";
    }
    if (t === "payment" && hasMeaningfulValue(values["RECEIPT_NUMBER"])) {
      return "completed";
    }
    if (
      t === "generate-application-number" &&
      hasMeaningfulValue(values["GENERATED_APPLICATION_NUMBER"])
    ) {
      return "completed";
    }
    if (t === "required-user" && hasMeaningfulValue(values["APPLICANT_FULL_NAME"])) {
      return "completed";
    }

    const flatFields = flattenActivityFields(act.Fields).filter((f) => isFieldVisible(f, values));
    if (flatFields.length > 0) {
      const requiredFields = flatFields.filter((f) => isFieldRequired(f, values));
      const anyFilled = flatFields.some((f) => hasMeaningfulValue(values[f.Name]));
      const allRequiredFilled =
        requiredFields.length > 0
          ? requiredFields.every((f) => hasMeaningfulValue(values[f.Name]))
          : anyFilled;

      if (anyFilled && allRequiredFilled) return "completed";
    }

    if (onActivePath) return "active";
    return "pending";
  };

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
    setFocusedSection(activityName);
    setCollapsedMap((prev) => ({ ...prev, [activityName]: false }));
    const id = `sec-${activityName.replace(/[^A-Za-z0-9_-]/g, "_")}`;
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact Sticky Testing Toolbar */}
      <Card className="p-3 md:px-4 md:py-3 space-y-2.5 sticky top-14 z-20 bg-white/95 backdrop-blur-md">
        {/* Top Row: Permit Identity + Primary Testing Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h1 className="text-sm font-semibold text-slate-900 truncate">
              {workflow.WorkflowDescription || "Permit Application"}
            </h1>
            <Badge tone="blue" className="font-mono">
              #{applicationNumber}
            </Badge>
            {values["GENERATED_APPLICATION_NUMBER"] && (
              <Badge tone="emerald" className="font-mono">
                Permit #{valueToString(values["GENERATED_APPLICATION_NUMBER"])}
              </Badge>
            )}
            <span className="text-[11px] text-slate-400 hidden sm:inline">
              · {displayedActivities.length} sections
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs">
              <span className="text-slate-500">Est. Total</span>
              <strong className="text-slate-900 font-semibold tabular-nums">
                ${estimatedFee.toFixed(2)}
              </strong>
            </div>

            <Button
              variant="subtle-blue"
              size="xs"
              onClick={() => {
                setValidationErrors({});
                setValidatedSummary(null);
                onAutoFillAll();
              }}
            >
              <Sparkles className="w-3.5 h-3.5" /> Auto-Fill All
            </Button>

            <Button variant="outline" size="xs" onClick={handleValidateAll}>
              <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" /> Validate All
            </Button>

            <Button variant="primary" size="xs" onClick={() => onOpenPdfCenter()}>
              <FileText className="w-3.5 h-3.5" /> Preview PDFs
            </Button>
          </div>
        </div>

        {/* Bottom Row: Search Fields, Scope, Active Route Path Filter, Expand/Collapse */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search fields or activities..."
                className="pl-8 pr-3 py-1 border border-slate-200 hover:border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 rounded-lg text-xs w-52 sm:w-60 outline-none bg-white transition-all"
              />
            </div>

            <SegmentedControl
              size="xs"
              value={scope}
              onChange={setScope}
              options={[
                { value: "forms-and-inputs", label: "Input & PDFs" },
                { value: "applicant", label: "Applicant" },
                { value: "all", label: `All (${activities.length})` },
              ]}
            />

            <button
              type="button"
              onClick={() => setActivePathOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-all ${
                activePathOnly
                  ? "bg-blue-50 border-blue-300 text-blue-700"
                  : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Filter className="w-3 h-3" />
              Active Route Path
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <Button variant="ghost" size="xs" onClick={() => setAllCollapsed(false)}>
              <ChevronsUpDown className="w-3.5 h-3.5" /> Expand All
            </Button>
            <Button variant="ghost" size="xs" onClick={() => setAllCollapsed(true)}>
              <ChevronsDownUp className="w-3.5 h-3.5" /> Collapse All
            </Button>
          </div>
        </div>

        {/* Validation Result Banner */}
        {validatedSummary && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 animate-field-in ${
              validatedSummary.errorCount === 0
                ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                : "bg-rose-50 border border-rose-200 text-rose-800"
            }`}
          >
            {validatedSummary.errorCount === 0 ? (
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                All visible required fields across {displayedActivities.length} sections passed
                validation.
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  Found {validatedSummary.errorCount} validation error(s) in{" "}
                  {validatedSummary.sectionErrors.length} section(s):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {validatedSummary.sectionErrors.map((se) => (
                    <button
                      key={se.activityName}
                      type="button"
                      onClick={() => scrollToSection(se.activityName)}
                      className="px-2 py-0.5 rounded-md bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 text-[11px] font-medium cursor-pointer transition-colors"
                    >
                      {se.activityName} ({se.count})
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Two-Column Workspace: Activity Navigation Left + Form Preview Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Activity Navigation */}
        <aside className="hidden lg:block lg:col-span-3 sticky top-44">
          <Card className="p-3 space-y-2 max-h-[calc(100vh-200px)] overflow-y-auto">
            <div className="px-2 pb-1.5 border-b border-slate-100 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Activity Navigation
              </span>
              <span className="text-[10px] font-medium text-slate-500 tabular-nums">
                {displayedActivities.length}
              </span>
            </div>

            <div className="space-y-0.5">
              {displayedActivities.map((act, idx) => {
                const sectionErrCount = flattenActivityFields(act.Fields).filter(
                  (f) => validationErrors[f.Name]
                ).length;
                const status = getActivityStatus(act, sectionErrCount);
                const isFocused = focusedSection === act.ActivityName;

                return (
                  <button
                    key={`${act.ActivityName}-${idx}`}
                    type="button"
                    onClick={() => scrollToSection(act.ActivityName)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 cursor-pointer transition-all ${
                      status === "error"
                        ? "bg-rose-50/90 text-rose-700 font-medium"
                        : isFocused
                        ? "bg-blue-50 text-blue-700 font-semibold ring-1 ring-blue-200/70"
                        : "hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {status === "error" ? (
                        <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      ) : status === "completed" ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      ) : status === "active" ? (
                        <CircleDot className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      ) : (
                        <Circle className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                      )}
                      <span className="truncate">
                        {idx + 1}. {act.ActivityName}
                      </span>
                    </span>
                    {sectionErrCount > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold shrink-0">
                        {sectionErrCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </Card>
        </aside>

        {/* Right Form Preview Cards */}
        <div className="lg:col-span-9 space-y-3.5">
          {displayedActivities.map((act, idx) => {
            const t = (act.Type || "form").toLowerCase();
            const isCollapsed = Boolean(collapsedMap[act.ActivityName]);
            const visibleFields = (act.Fields || []).filter((f) => isFieldVisible(f, values));
            const secId = `sec-${act.ActivityName.replace(/[^A-Za-z0-9_-]/g, "_")}`;
            const sectionErrCount = flattenActivityFields(act.Fields).filter(
              (f) => validationErrors[f.Name]
            ).length;
            const status = getActivityStatus(act, sectionErrCount);

            const cardBorderClass =
              status === "error"
                ? "border-rose-300 ring-1 ring-rose-100"
                : status === "completed"
                ? "border-emerald-200/90"
                : status === "active"
                ? "border-slate-200/90 hover:border-slate-300"
                : "border-slate-200/70 opacity-95";

            const badgeStepClass =
              status === "error"
                ? "bg-rose-600 text-white"
                : status === "completed"
                ? "bg-emerald-600 text-white"
                : status === "active"
                ? "bg-blue-600 text-white"
                : "bg-slate-200 text-slate-600";

            return (
              <section
                id={secId}
                key={`${act.ActivityName}-${idx}`}
                onFocus={() => setFocusedSection(act.ActivityName)}
                className={`bg-white rounded-xl border shadow-xs overflow-hidden scroll-mt-44 transition-all ${cardBorderClass}`}
              >
                {/* Activity Card Header */}
                <button
                  type="button"
                  onClick={() => toggleCollapse(act.ActivityName)}
                  className="w-full px-5 py-3.5 bg-slate-50/70 hover:bg-slate-100/70 border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span
                      className={`w-6 h-6 rounded-full text-[11px] font-semibold flex items-center justify-center shrink-0 ${badgeStepClass}`}
                    >
                      {status === "completed" ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        idx + 1
                      )}
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-slate-900 truncate">
                        {act.ActivityName}
                      </h2>
                      {act.Description && (
                        <p className="text-[11px] text-slate-500 truncate max-w-xl">
                          {act.Description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {status === "error" && (
                      <Badge tone="rose">{sectionErrCount} required</Badge>
                    )}
                    {status === "completed" && <Badge tone="emerald">Completed</Badge>}
                    {status === "active" && <Badge tone="blue">Active Path</Badge>}
                    {status === "pending" && <Badge tone="neutral">Alternate / Pending</Badge>}
                    {act.RoleName && <Badge tone="amber">{act.RoleName}</Badge>}
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono text-[10px]">
                      {act.Type || "form"}
                    </span>
                  </div>
                </button>

                {/* Activity Card Body */}
                {!isCollapsed && (
                  <div className="p-5 md:p-6 space-y-4">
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
                      <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-4">
                        Terminal activity: <strong className="text-slate-900">{act.ActivityName}</strong>
                        {act.Description ? ` — ${act.Description}` : ""}
                      </div>
                    ) : visibleFields.length === 0 ? (
                      <div className="text-xs text-slate-400 italic py-2">
                        No visible fields in this section (hidden by current conditions or empty).
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {act.HelpText && (
                          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/70 rounded-lg px-3.5 py-2.5">
                            {act.HelpText}
                          </p>
                        )}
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
            <Card className="p-10 text-center text-xs text-slate-500">
              No sections match your current filters. Switch scope to &quot;All&quot; or clear the
              search filter.
            </Card>
          )}

          {/* Bottom Action Bar */}
          <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setValidationErrors({});
                setValidatedSummary(null);
                onResetAll();
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset All Fields
            </Button>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="outline" size="sm" onClick={handleValidateAll}>
                Validate Full Form
              </Button>
              <Button variant="subtle-blue" size="sm" onClick={() => onOpenPdfCenter()}>
                Generate &amp; Preview PDFs
              </Button>
              <Button variant="primary" size="sm" onClick={handleSubmitFull}>
                Submit Application
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
