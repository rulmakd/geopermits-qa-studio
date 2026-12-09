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
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  Sparkles,
  X,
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
  embedded?: boolean;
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
  embedded = false,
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
  const [activityNavOpen, setActivityNavOpen] = useState<boolean>(!embedded);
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

  const toolbarContent = (
    <div className="space-y-2">
      {/* Top Row: Permit Identity + Primary Testing Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => setActivityNavOpen((v) => !v)}
            title={activityNavOpen ? "Hide activity navigation" : "Show activity navigation"}
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
              activityNavOpen
                ? "bg-blue-50 border-blue-200 text-blue-700"
                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            {activityNavOpen ? (
              <PanelLeftClose className="w-3.5 h-3.5" />
            ) : (
              <PanelLeftOpen className="w-3.5 h-3.5" />
            )}
            <span>Activities ({displayedActivities.length})</span>
          </button>

          <h1 className="text-xs sm:text-sm font-semibold text-slate-900 truncate max-w-[220px] sm:max-w-xs">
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
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-md px-2 py-1 text-[11px] h-7">
            <span className="text-slate-500">Est.</span>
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
            <Sparkles className="w-3 h-3" /> Auto-Fill
          </Button>

          <Button variant="outline" size="xs" onClick={handleValidateAll}>
            <CheckCircle2 className="w-3 h-3 text-blue-600" /> Validate
          </Button>

          <Button variant="primary" size="xs" onClick={() => onOpenPdfCenter()}>
            <FileText className="w-3 h-3" /> PDFs
          </Button>
        </div>
      </div>

      {/* Bottom Row: Search Fields, Scope, Active Route Path Filter, Expand/Collapse */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative">
            <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search fields or activities..."
              className="pl-7 pr-2.5 py-1 border border-slate-200 hover:border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 rounded-md text-[11px] w-44 sm:w-52 h-7 outline-none bg-white transition-all"
            />
          </div>

          <SegmentedControl
            size="xs"
            value={scope}
            onChange={setScope}
            options={[
              { value: "forms-and-inputs", label: "Inputs & PDFs" },
              { value: "applicant", label: "Applicant" },
              { value: "all", label: `All (${activities.length})` },
            ]}
          />

          <button
            type="button"
            onClick={() => setActivePathOnly((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium h-7 cursor-pointer transition-all ${
              activePathOnly
                ? "bg-blue-50 border-blue-300 text-blue-700"
                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Filter className="w-3 h-3" />
            Active Route
          </button>
        </div>

        <div className="flex items-center gap-1">
          <Button variant="ghost" size="xs" onClick={() => setAllCollapsed(false)}>
            <ChevronsUpDown className="w-3 h-3" /> Expand
          </Button>
          <Button variant="ghost" size="xs" onClick={() => setAllCollapsed(true)}>
            <ChevronsDownUp className="w-3 h-3" /> Collapse
          </Button>
        </div>
      </div>

      {/* Validation Result Banner */}
      {validatedSummary && (
        <div
          className={`rounded-lg px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 animate-field-in ${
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
                    className="px-2 py-0.5 rounded bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 text-[11px] font-medium cursor-pointer transition-colors"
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
  );

  const navListContent = (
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
            className={`w-full text-left px-2 py-1.5 rounded-md text-xs flex items-center justify-between gap-1.5 cursor-pointer transition-all ${
              status === "error"
                ? "bg-rose-50/90 text-rose-700 font-medium"
                : isFocused
                ? "bg-blue-50 text-blue-700 font-semibold ring-1 ring-blue-200/70"
                : "hover:bg-slate-100/70 text-slate-700"
            }`}
          >
            <span className="flex items-center gap-1.5 min-w-0">
              {status === "error" ? (
                <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
              ) : status === "completed" ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              ) : status === "active" ? (
                <CircleDot className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              ) : (
                <Circle className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              )}
              <span className="truncate text-[11px]">
                {idx + 1}. {act.ActivityName}
              </span>
            </span>
            {sectionErrCount > 0 && (
              <span className="px-1.5 py-0 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold shrink-0">
                {sectionErrCount}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  const formSectionsContent = (
    <>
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
            className={`bg-white rounded-lg border shadow-2xs overflow-hidden scroll-mt-4 transition-all ${cardBorderClass}`}
          >
            {/* Activity Card Header */}
            <button
              type="button"
              onClick={() => toggleCollapse(act.ActivityName)}
              className="w-full px-3.5 py-2.5 bg-slate-50/70 hover:bg-slate-100/70 border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {isCollapsed ? (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
                <span
                  className={`w-5 h-5 rounded-full text-[10px] font-semibold flex items-center justify-center shrink-0 ${badgeStepClass}`}
                >
                  {status === "completed" ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    idx + 1
                  )}
                </span>
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-[13px] font-semibold text-slate-900 truncate">
                    {act.ActivityName}
                  </h2>
                  {act.Description && (
                    <p className="text-[11px] text-slate-500 truncate max-w-xl">
                      {act.Description}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {status === "error" && (
                  <Badge tone="rose">{sectionErrCount} required</Badge>
                )}
                {status === "completed" && <Badge tone="emerald">Done</Badge>}
                {status === "active" && <Badge tone="blue">Active</Badge>}
                {status === "pending" && <Badge tone="neutral">Pending</Badge>}
                {act.RoleName && <Badge tone="amber">{act.RoleName}</Badge>}
                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px]">
                  {act.Type || "form"}
                </span>
              </div>
            </button>

            {/* Activity Card Body */}
            {!isCollapsed && (
              <div className="p-3.5 sm:p-4 space-y-3.5">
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
                  <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
                    Terminal activity: <strong className="text-slate-900">{act.ActivityName}</strong>
                    {act.Description ? ` — ${act.Description}` : ""}
                  </div>
                ) : visibleFields.length === 0 ? (
                  <div className="text-xs text-slate-400 italic py-1.5">
                    No visible fields in this section (hidden by current conditions or empty).
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {act.HelpText && (
                      <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/70 rounded-lg px-3 py-2">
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
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-xs text-slate-500">
          No sections match your current filters. Switch scope to &quot;All&quot; or clear the
          search filter.
        </div>
      )}

      {/* Bottom Action Bar */}
      <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <Button
          variant="outline"
          size="xs"
          onClick={() => {
            setValidationErrors({});
            setValidatedSummary(null);
            onResetAll();
          }}
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset All
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="xs" onClick={handleValidateAll}>
            Validate Form
          </Button>
          <Button variant="subtle-blue" size="xs" onClick={() => onOpenPdfCenter()}>
            Preview PDFs
          </Button>
          <Button variant="primary" size="xs" onClick={handleSubmitFull}>
            Submit Application
          </Button>
        </div>
      </div>
    </>
  );

  // Embedded IDE Preview Mode: single clean scroll pane, collapsible nav drawer, zero nested scrollbars
  if (embedded) {
    return (
      <div className="h-full min-h-0 flex flex-col overflow-hidden bg-[#f8fafc]">
        <div className="shrink-0 bg-white border-b border-slate-200 px-3 py-2">
          {toolbarContent}
        </div>

        <div className="flex-1 min-h-0 flex relative overflow-hidden">
          {activityNavOpen && (
            <aside className="w-52 sm:w-56 shrink-0 border-r border-slate-200 bg-white flex flex-col min-h-0">
              <div className="px-2.5 py-2 border-b border-slate-100 flex items-center justify-between shrink-0">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Activity Navigation
                </span>
                <button
                  type="button"
                  onClick={() => setActivityNavOpen(false)}
                  title="Collapse activity navigation"
                  className="p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-1.5">{navListContent}</div>
            </aside>
          )}

          <div className="flex-1 min-w-0 min-h-0 overflow-y-auto p-3 space-y-3">
            {formSectionsContent}
          </div>
        </div>
      </div>
    );
  }

  // Standalone Full Form Tab Mode
  return (
    <div className="space-y-3">
      <Card className="p-3 sticky top-0 z-20 bg-white/95 backdrop-blur-md">{toolbarContent}</Card>

      <div className="flex flex-col lg:flex-row gap-3 items-start">
        {activityNavOpen && (
          <aside className="w-full lg:w-60 shrink-0 lg:sticky lg:top-[106px]">
            <Card className="p-2.5 space-y-1.5">
              <div className="px-1.5 pb-1.5 border-b border-slate-100 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Activity Navigation ({displayedActivities.length})
                </span>
                <button
                  type="button"
                  onClick={() => setActivityNavOpen(false)}
                  title="Collapse activity navigation"
                  className="p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <PanelLeftClose className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="max-h-[calc(100vh-220px)] overflow-y-auto">{navListContent}</div>
            </Card>
          </aside>
        )}

        <div className="flex-1 min-w-0 w-full space-y-3">{formSectionsContent}</div>
      </div>
    </div>
  );
}
