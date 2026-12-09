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
  MoreHorizontal,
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
import { DropdownMenu, DropdownTriggerButton } from "./ui/DropdownMenu";
import { Badge, Button, Card, INPUT_FIELD_CLASS, SegmentedControl } from "./ui/Primitives";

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
    <div className="space-y-2.5">
      {/* Top Row: Permit Identity + Organized Testing Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setActivityNavOpen((v) => !v)}
            title={activityNavOpen ? "Hide activity navigation" : "Show activity navigation"}
            className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border text-[13px] font-medium cursor-pointer transition-colors ${
              activityNavOpen
                ? "bg-blue-50 dark:bg-blue-500/15 border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-300"
                : "bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800"
            }`}
          >
            {activityNavOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
            <span>Steps ({displayedActivities.length})</span>
          </button>

          <h1
            className={`${
              embedded ? "text-[18px]" : "text-[22px] sm:text-[24px]"
            } font-semibold tracking-tight text-slate-900 dark:text-zinc-100 truncate max-w-[260px] sm:max-w-md`}
          >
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

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg px-3 text-[14px] h-8">
            <span className="text-slate-500 dark:text-zinc-400">Est.</span>
            <strong className="text-slate-900 dark:text-zinc-100 font-semibold tabular-nums">
              ${estimatedFee.toFixed(2)}
            </strong>
          </div>

          <Button variant="outline" size="xs" onClick={handleValidateAll}>
            <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400" /> Validate
          </Button>

          <DropdownMenu
            align="right"
            widthClass="w-56"
            sections={[
              {
                title: "Preview Actions",
                items: [
                  {
                    id: "ff-autofill",
                    label: "Auto-Fill Sample Data",
                    icon: <Sparkles className="w-4 h-4" />,
                    onClick: () => {
                      setValidationErrors({});
                      setValidatedSummary(null);
                      onAutoFillAll();
                    },
                  },
                  {
                    id: "ff-pdfs",
                    label: "Preview PDFs",
                    icon: <FileText className="w-4 h-4" />,
                    onClick: () => onOpenPdfCenter(),
                  },
                  {
                    id: "ff-expand",
                    label: "Expand All Sections",
                    icon: <ChevronsUpDown className="w-4 h-4" />,
                    onClick: () => setAllCollapsed(false),
                  },
                  {
                    id: "ff-collapse",
                    label: "Collapse All Sections",
                    icon: <ChevronsDownUp className="w-4 h-4" />,
                    onClick: () => setAllCollapsed(true),
                  },
                ],
              },
              {
                title: "Reset",
                items: [
                  {
                    id: "ff-reset",
                    label: "Reset All Fields",
                    icon: <RotateCcw className="w-4 h-4" />,
                    tone: "danger",
                    onClick: () => {
                      setValidationErrors({});
                      setValidatedSummary(null);
                      onResetAll();
                    },
                  },
                ],
              },
            ]}
            trigger={(open) => (
              <DropdownTriggerButton
                label="Actions"
                icon={<MoreHorizontal className="w-4 h-4" />}
                open={open}
                variant="secondary"
              />
            )}
          />

          <Button variant="primary" size="xs" onClick={() => onOpenPdfCenter()}>
            <FileText className="w-4 h-4" /> PDFs
          </Button>
        </div>
      </div>

      {/* Bottom Row: Search Fields, Scope, Active Route Path Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100 dark:border-zinc-800/80">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search fields or activities..."
              className={`pl-9 pr-3 py-1 rounded-lg text-[14px] w-52 sm:w-60 h-8 ${INPUT_FIELD_CLASS}`}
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
            className={`inline-flex items-center gap-1.5 px-3 rounded-lg border text-[13px] font-medium h-8 cursor-pointer transition-all ${
              activePathOnly
                ? "bg-blue-50 dark:bg-blue-500/15 border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-300"
                : "bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800"
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            Active Route
          </button>
        </div>
      </div>

      {/* Validation Result Banner */}
      {validatedSummary && (
        <div
          className={`rounded-xl px-4 py-3 text-[14px] flex flex-wrap items-center justify-between gap-2.5 animate-field-in ${
            validatedSummary.errorCount === 0
              ? "bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-900 dark:text-emerald-200"
              : "bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-500/40 text-rose-900 dark:text-rose-200"
          }`}
        >
          {validatedSummary.errorCount === 0 ? (
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              All visible required fields across {displayedActivities.length} sections passed
              validation.
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                Found {validatedSummary.errorCount} validation error(s) in{" "}
                {validatedSummary.sectionErrors.length} section(s):
              </div>
              <div className="flex flex-wrap gap-2">
                {validatedSummary.sectionErrors.map((se) => (
                  <button
                    key={se.activityName}
                    type="button"
                    onClick={() => scrollToSection(se.activityName)}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-[13px] font-medium cursor-pointer transition-colors"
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
    <div className="space-y-1">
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
            className={`w-full text-left px-2.5 py-2 rounded-lg text-[14px] flex items-center justify-between gap-2 cursor-pointer transition-all ${
              status === "error"
                ? "bg-rose-50/90 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 font-medium"
                : isFocused
                ? "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-semibold ring-1 ring-blue-200/80 dark:ring-blue-500/30"
                : "hover:bg-slate-100/80 dark:hover:bg-zinc-800/70 text-slate-700 dark:text-zinc-300"
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              {status === "error" ? (
                <AlertCircle className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0" />
              ) : status === "completed" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 dark:text-emerald-400 shrink-0" />
              ) : status === "active" ? (
                <CircleDot className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              ) : (
                <Circle className="w-4 h-4 text-slate-300 dark:text-zinc-600 shrink-0" />
              )}
              <span className="truncate">
                {idx + 1}. {act.ActivityName}
              </span>
            </span>
            {sectionErrCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-[11px] font-bold shrink-0">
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
            ? "border-rose-300 dark:border-rose-500/50 ring-1 ring-rose-100 dark:ring-rose-500/20"
            : status === "completed"
            ? "border-emerald-200/90 dark:border-emerald-500/35"
            : status === "active"
            ? "border-slate-200/90 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700"
            : "border-slate-200/70 dark:border-zinc-800/80 opacity-95";

        const badgeStepClass =
          status === "error"
            ? "bg-rose-600 text-white"
            : status === "completed"
            ? "bg-emerald-600 text-white"
            : status === "active"
            ? "bg-blue-600 text-white"
            : "bg-slate-200 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400";

        return (
          <section
            id={secId}
            key={`${act.ActivityName}-${idx}`}
            onFocus={() => setFocusedSection(act.ActivityName)}
            className={`bg-white dark:bg-[#111114] rounded-xl border shadow-2xs overflow-hidden scroll-mt-4 transition-all ${cardBorderClass}`}
          >
            {/* Activity Card Header */}
            <button
              type="button"
              onClick={() => toggleCollapse(act.ActivityName)}
              className="w-full px-4 py-3 bg-slate-50/70 dark:bg-zinc-900/50 hover:bg-slate-100/70 dark:hover:bg-zinc-800/70 border-b border-slate-200/70 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                {isCollapsed ? (
                  <ChevronRight className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0" />
                )}
                <span
                  className={`w-6 h-6 rounded-full text-[12px] font-semibold flex items-center justify-center shrink-0 ${badgeStepClass}`}
                >
                  {status === "completed" ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    idx + 1
                  )}
                </span>
                <div className="min-w-0">
                  <h2 className="text-[17px] sm:text-[18px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
                    {act.ActivityName}
                  </h2>
                  {act.Description && (
                    <p className="text-[13px] text-slate-500 dark:text-zinc-400 truncate max-w-2xl">
                      {act.Description}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {status === "error" && (
                  <Badge tone="rose">{sectionErrCount} required</Badge>
                )}
                {status === "completed" && <Badge tone="emerald">Done</Badge>}
                {status === "active" && <Badge tone="blue">Active</Badge>}
                {status === "pending" && <Badge tone="neutral">Pending</Badge>}
                {act.RoleName && <Badge tone="amber">{act.RoleName}</Badge>}
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 border border-slate-200/70 dark:border-zinc-700 font-mono text-[12px]">
                  {act.Type || "form"}
                </span>
              </div>
            </button>

            {/* Activity Card Body */}
            {!isCollapsed && (
              <div className="p-4 sm:p-5 space-y-4">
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
                  <div className="text-[14px] text-slate-600 dark:text-zinc-300 bg-slate-50 dark:bg-zinc-900/50 border border-slate-200 dark:border-zinc-800 rounded-xl p-4">
                    Terminal activity:{" "}
                    <strong className="text-slate-900 dark:text-zinc-100">
                      {act.ActivityName}
                    </strong>
                    {act.Description ? ` — ${act.Description}` : ""}
                  </div>
                ) : visibleFields.length === 0 ? (
                  <div className="text-[14px] text-slate-400 dark:text-zinc-500 italic py-2">
                    No visible fields in this section (hidden by current conditions or empty).
                  </div>
                ) : (
                  <div className="space-y-4">
                    {act.HelpText && (
                      <p className="text-[14px] text-slate-600 dark:text-zinc-300 bg-slate-50 dark:bg-zinc-900/50 border border-slate-200/70 dark:border-zinc-800 rounded-xl px-4 py-3">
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
        <div className="bg-white dark:bg-[#111114] border border-slate-200 dark:border-zinc-800 rounded-xl p-10 text-center text-[14px] text-slate-500 dark:text-zinc-400">
          No sections match your current filters. Switch scope to &quot;All&quot; or clear the
          search filter.
        </div>
      )}

      {/* Bottom Action Bar */}
      <div className="bg-white dark:bg-[#111114] border border-slate-200 dark:border-zinc-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setValidationErrors({});
            setValidatedSummary(null);
            onResetAll();
          }}
        >
          <RotateCcw className="w-4 h-4" /> Reset All
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleValidateAll}>
            Validate Form
          </Button>
          <Button variant="subtle-blue" size="sm" onClick={() => onOpenPdfCenter()}>
            Preview PDFs
          </Button>
          <Button variant="primary" size="sm" onClick={handleSubmitFull}>
            Submit Application
          </Button>
        </div>
      </div>
    </>
  );

  // Embedded IDE Preview Mode
  if (embedded) {
    return (
      <div className="h-full min-h-0 flex flex-col overflow-hidden bg-[#f8fafc] dark:bg-[#09090b]">
        <div className="shrink-0 bg-white dark:bg-[#111114] border-b border-slate-200 dark:border-zinc-800 px-3.5 py-2.5">
          {toolbarContent}
        </div>

        <div className="flex-1 min-h-0 flex relative overflow-hidden">
          {activityNavOpen && (
            <aside className="w-60 sm:w-64 shrink-0 border-r border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#0c0c0f] flex flex-col min-h-0">
              <div className="px-3 py-2.5 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between shrink-0">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                  Activity Navigation
                </span>
                <button
                  type="button"
                  onClick={() => setActivityNavOpen(false)}
                  title="Collapse activity navigation"
                  className="p-1 rounded text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-2">{navListContent}</div>
            </aside>
          )}

          <div className="flex-1 min-w-0 min-h-0 overflow-y-auto p-4 space-y-4">
            {formSectionsContent}
          </div>
        </div>
      </div>
    );
  }

  // Standalone Full Form Tab Mode
  return (
    <div className="max-w-7xl w-full mx-auto space-y-4">
      <Card className="p-4 sticky top-0 z-20 bg-white/95 dark:bg-[#111114]/95 backdrop-blur-md">
        {toolbarContent}
      </Card>

      <div className="flex flex-col lg:flex-row gap-4 items-start">
        {activityNavOpen && (
          <aside className="w-full lg:w-68 shrink-0 lg:sticky lg:top-[124px]">
            <Card className="p-3 space-y-2">
              <div className="px-1.5 pb-2 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                  Activity Navigation ({displayedActivities.length})
                </span>
                <button
                  type="button"
                  onClick={() => setActivityNavOpen(false)}
                  title="Collapse activity navigation"
                  className="p-1 rounded text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-[calc(100vh-240px)] overflow-y-auto">{navListContent}</div>
            </Card>
          </aside>
        )}

        <div className="flex-1 min-w-0 w-full space-y-4">{formSectionsContent}</div>
      </div>
    </div>
  );
}
