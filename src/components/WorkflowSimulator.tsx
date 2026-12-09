"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  GitBranch,
  ListChecks,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Save,
  Sparkles,
  X,
} from "lucide-react";
import {
  computeEstimatedFee,
  flattenActivityFields,
  isFieldVisible,
  resolveNextActivity,
  validateActivityFields,
  valueToString,
} from "@/lib/geopermits/evaluator";
import { generateSampleTestData } from "@/lib/geopermits/validator";
import { FormValue, FormValues, WorkflowActivity, WorkflowDefinition } from "@/lib/geopermits/types";
import {
  CallWorkflowView,
  EmailActivityView,
  EndActivityView,
  GenerateAppNumberView,
  ParcelSearchView,
  PaymentActivityView,
  PrintTemplateInlineView,
  RequireUserView,
  SignoffActivityView,
} from "./ActivityRenderers";
import { FormFieldRenderer } from "./FormFieldRenderer";
import { DropdownMenu, DropdownTriggerButton } from "./ui/DropdownMenu";
import { Badge, Button, Card, SegmentedControl } from "./ui/Primitives";

interface WorkflowSimulatorProps {
  workflow: WorkflowDefinition;
  values: FormValues;
  applicationNumber: string;
  currentActivityName: string;
  visitedActivities: string[];
  embedded?: boolean;
  onSetCurrentActivity: (name: string) => void;
  onRecordVisited: (name: string) => void;
  onChange: (name: string, value: FormValue, isManualCalcEdit?: boolean) => void;
  onBulkChange: (patch: FormValues) => void;
  onDiscard: () => void;
  onSaveExit: () => void;
  onSubmitApplication: () => void;
  onOpenPdfCenter: (activityName?: string) => void;
}

export function WorkflowSimulator({
  workflow,
  values,
  applicationNumber,
  currentActivityName,
  visitedActivities,
  embedded = false,
  onSetCurrentActivity,
  onRecordVisited,
  onChange,
  onBulkChange,
  onDiscard,
  onSaveExit,
  onSubmitApplication,
  onOpenPdfCenter,
}: WorkflowSimulatorProps) {
  const [qaScope, setQaScope] = useState<"applicant" | "full">("full");
  const [stepsOpen, setStepsOpen] = useState<boolean>(!embedded);
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [showFeeDetails, setShowFeeDetails] = useState(false);
  const [showQaMeta, setShowQaMeta] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [historyStack, setHistoryStack] = useState<string[]>([]);

  const activities = workflow.Activities || [];
  const currentActivity: WorkflowActivity | undefined =
    activities.find((a) => a.ActivityName === currentActivityName) || activities[0];

  const stepperActivities = useMemo(() => {
    if (qaScope === "full") {
      return activities;
    }
    return activities.filter((a) => {
      if (a.VisibleToApplicant === false) return false;
      if (a.RoleName && a.VisibleToApplicant !== true) return false;
      return true;
    });
  }, [activities, qaScope]);

  const estimatedFee = useMemo(() => computeEstimatedFee(workflow, values), [workflow, values]);

  const nextPreview = useMemo(() => {
    if (!currentActivity) return null;
    return resolveNextActivity(workflow, currentActivity, values);
  }, [workflow, currentActivity, values]);

  if (!currentActivity) {
    return (
      <Card className="p-8 text-center text-[14px] text-slate-500 dark:text-zinc-400">
        No activities found in this workflow JSON.
      </Card>
    );
  }

  const actType = (currentActivity.Type || "form").toLowerCase();
  const visibleFields = (currentActivity.Fields || []).filter((f) => isFieldVisible(f, values));
  const errorCount = Object.keys(errors).length;
  const currentStepIdx = stepperActivities.findIndex(
    (a) => a.ActivityName === currentActivity.ActivityName
  );

  const handleNext = () => {
    if (actType === "form" || !currentActivity.Type) {
      const validationErrors = validateActivityFields(currentActivity, values);
      if (Object.keys(validationErrors).length > 0) {
        setErrors(validationErrors);
        return;
      }
    }
    setErrors({});
    onRecordVisited(currentActivity.ActivityName);

    if (actType === "generate-application-number" && !values["GENERATED_APPLICATION_NUMBER"]) {
      const prefix = workflow.NumberPrefix || "APP";
      const start = workflow.StartingNumber || 1000;
      const len = workflow.FixedClientApplicationNumberLength || 4;
      onBulkChange({
        GENERATED_APPLICATION_NUMBER: `${prefix}-${String(start).padStart(len, "0")}`,
      });
    }

    const res = resolveNextActivity(workflow, currentActivity, values);
    if (res.nextActivity) {
      setHistoryStack((prev) => [...prev, currentActivity.ActivityName]);
      onSetCurrentActivity(res.nextActivity.ActivityName);
    } else {
      onSubmitApplication();
    }
  };

  const handleBack = () => {
    setErrors({});
    if (historyStack.length > 0) {
      const prev = historyStack[historyStack.length - 1];
      setHistoryStack((s) => s.slice(0, -1));
      onSetCurrentActivity(prev);
      return;
    }
    const idx = stepperActivities.findIndex((a) => a.ActivityName === currentActivity.ActivityName);
    if (idx > 0) {
      onSetCurrentActivity(stepperActivities[idx - 1].ActivityName);
    }
  };

  const handleAutoFillCurrentStep = () => {
    const sample = generateSampleTestData({ ...workflow, Activities: [currentActivity] });
    if (actType === "parcelsearch") {
      onBulkChange({
        PARCEL_SEARCH_ParcelID: "211-30-0",
        PARCEL_SEARCH_PARCELID: "211-30-0",
        PARCEL_SEARCH_Address: "123 NORTH HATFIELD RD",
        PARCEL_SEARCH_ADDRESS: "123 NORTH HATFIELD RD",
        PARCEL_SEARCH_City: "Hatfield",
        PARCEL_SEARCH_State: "MA",
        PARCEL_SEARCH_Zip: "01038",
        PARCEL_SEARCH_ZIPCODE: "01038",
        PARCEL_SEARCH_UNITNUMBER: "",
        PARCEL_SEARCH_OwnerName: "OMASTA GREGORY J",
        PARCEL_SEARCH_OwnerAddress: "123 NORTH HATFIELD RD",
        PARCEL_SEARCH_OwnerAddr1: "123 NORTH HATFIELD RD",
        PARCEL_SEARCH_OwnerCity: "Hatfield",
        PARCEL_SEARCH_OwnerState: "MA",
        PARCEL_SEARCH_OwnerZip: "01038",
        PARCEL_SEARCH_OwnerPhone: "413-555-0142",
        PARCEL_SEARCH_OwnerEmail: "gregory.omasta@example.com",
      });
      return;
    }
    onBulkChange(sample);
    setErrors({});
  };

  const handleAutoFillAllWorkflow = () => {
    const sample = generateSampleTestData(workflow);
    onBulkChange({
      ...sample,
      PARCEL_SEARCH_ParcelID: "211-30-0",
      PARCEL_SEARCH_PARCELID: "211-30-0",
      PARCEL_SEARCH_Address: "123 NORTH HATFIELD RD",
      PARCEL_SEARCH_ADDRESS: "123 NORTH HATFIELD RD",
      PARCEL_SEARCH_City: "Hatfield",
      PARCEL_SEARCH_State: "MA",
      PARCEL_SEARCH_Zip: "01038",
      PARCEL_SEARCH_ZIPCODE: "01038",
      PARCEL_SEARCH_UNITNUMBER: "",
      PARCEL_SEARCH_OwnerName: "OMASTA GREGORY J",
      PARCEL_SEARCH_OwnerAddress: "123 NORTH HATFIELD RD",
      PARCEL_SEARCH_OwnerAddr1: "123 NORTH HATFIELD RD",
      PARCEL_SEARCH_OwnerCity: "Hatfield",
      PARCEL_SEARCH_OwnerState: "MA",
      PARCEL_SEARCH_OwnerZip: "01038",
      PARCEL_SEARCH_OwnerPhone: "413-555-0142",
      PARCEL_SEARCH_OwnerEmail: "gregory.omasta@example.com",
    });
    setErrors({});
  };

  return (
    <div className="h-full min-h-0 flex flex-col bg-white dark:bg-[#09090b] overflow-hidden">
      {/* Clean Simulator Header Toolbar */}
      <div className="shrink-0 px-4 py-2.5 border-b border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#111114] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setStepsOpen((v) => !v)}
            title={stepsOpen ? "Collapse workflow steps" : "Expand workflow steps"}
            className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border text-[13px] font-medium cursor-pointer transition-colors ${
              stepsOpen
                ? "bg-blue-50 dark:bg-blue-500/15 border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-300"
                : "bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800"
            }`}
          >
            {stepsOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
            <span>
              Steps ({currentStepIdx >= 0 ? currentStepIdx + 1 : 1}/{stepperActivities.length})
            </span>
          </button>

          <h2
            className={`${
              embedded ? "text-[17px]" : "text-[20px]"
            } font-semibold tracking-tight text-slate-900 dark:text-zinc-100 truncate max-w-[240px] sm:max-w-sm`}
          >
            {workflow.WorkflowDescription || "Permit Application"}
          </h2>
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
          <SegmentedControl
            size="xs"
            value={qaScope}
            onChange={setQaScope}
            options={[
              { value: "applicant", label: "Applicant" },
              { value: "full", label: `Full E2E (${activities.length})` },
            ]}
          />

          <div className="inline-flex items-center gap-2 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg px-3 text-[13px] h-8">
            <span className="text-slate-500 dark:text-zinc-400">
              Est.{" "}
              <strong className="text-slate-900 dark:text-zinc-100 font-semibold tabular-nums">
                ${estimatedFee.toFixed(2)}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => setShowFeeDetails((v) => !v)}
              className="text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
            >
              {showFeeDetails ? "Hide" : "Details"}
            </button>
          </div>

          <DropdownMenu
            align="right"
            widthClass="w-56"
            sections={[
              {
                title: "Preview Actions",
                items: [
                  {
                    id: "sim-autofill-step",
                    label: "Fill Current Step",
                    icon: <Sparkles className="w-4 h-4" />,
                    onClick: handleAutoFillCurrentStep,
                  },
                  {
                    id: "sim-autofill-all",
                    label: "Auto-Fill All Steps",
                    icon: <Sparkles className="w-4 h-4" />,
                    onClick: handleAutoFillAllWorkflow,
                  },
                  {
                    id: "sim-pdfs",
                    label: "Preview PDFs",
                    icon: <FileText className="w-4 h-4" />,
                    onClick: () => onOpenPdfCenter(),
                  },
                  {
                    id: "sim-summary",
                    label: "Application Summary",
                    icon: <ListChecks className="w-4 h-4" />,
                    onClick: () => setShowSummaryModal(true),
                  },
                  {
                    id: "sim-trace",
                    label: showQaMeta ? "Hide QA Trace" : "Show QA Trace",
                    icon: <Eye className="w-4 h-4" />,
                    active: showQaMeta,
                    onClick: () => setShowQaMeta((v) => !v),
                  },
                ],
              },
              {
                title: "Reset",
                items: [
                  {
                    id: "sim-discard",
                    label: "Discard & Reset",
                    icon: <RotateCcw className="w-4 h-4" />,
                    tone: "danger",
                    onClick: onDiscard,
                  },
                ],
              },
            ]}
            trigger={(open) => (
              <DropdownTriggerButton
                label="More Actions"
                icon={<MoreHorizontal className="w-4 h-4" />}
                open={open}
                variant="secondary"
              />
            )}
          />
        </div>
      </div>

      {/* Collapsible Fee Summary Banner */}
      {showFeeDetails && (
        <div className="shrink-0 bg-blue-50/60 dark:bg-blue-500/10 border-b border-blue-200/70 dark:border-blue-500/30 px-4 py-2.5 text-[14px] flex flex-wrap items-center justify-between gap-2 animate-field-in">
          <div className="flex flex-wrap items-center gap-5 text-slate-700 dark:text-zinc-300">
            <span className="font-semibold text-slate-900 dark:text-zinc-100">Fee Summary</span>
            <span>
              Subtotal:{" "}
              <strong className="tabular-nums text-slate-900 dark:text-zinc-100">
                ${Number(values["FeeSubtotal"] || 0).toFixed(2)}
              </strong>
            </span>
            <span>
              Estimated Total:{" "}
              <strong className="tabular-nums text-slate-900 dark:text-zinc-100">
                ${estimatedFee.toFixed(2)}
              </strong>
            </span>
            {values["RECEIPT_NUMBER"] && (
              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                Paid: ${valueToString(values["TOTAL_FEES_PAID"])} (Receipt{" "}
                {valueToString(values["RECEIPT_NUMBER"])})
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowFeeDetails(false)}
            className="text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-zinc-100 cursor-pointer text-[13px] font-medium"
          >
            Close
          </button>
        </div>
      )}

      {/* Two-Column Body */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {stepsOpen && (
          <aside className="w-full md:w-64 lg:w-72 shrink-0 border-b md:border-b-0 md:border-r border-slate-200/80 dark:border-zinc-800 bg-slate-50/50 dark:bg-[#0c0c0f] p-3 flex flex-col gap-3 max-h-[240px] md:max-h-none overflow-y-auto">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                Workflow Steps ({stepperActivities.length})
              </span>
              <button
                type="button"
                onClick={() => setStepsOpen(false)}
                title="Collapse steps"
                className="p-1 rounded text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-200/60 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative space-y-0">
              {stepperActivities.map((act, idx) => {
                const isActive = act.ActivityName === currentActivity.ActivityName;
                const isCompleted = visitedActivities.includes(act.ActivityName) && !isActive;
                const hasStepError = isActive && errorCount > 0;
                const isLast = idx === stepperActivities.length - 1;

                return (
                  <div key={`${act.ActivityName}-${idx}`} className="relative flex items-start gap-2.5 pb-3.5">
                    {!isLast && (
                      <span
                        className={`absolute left-[11px] top-6 bottom-0 w-[1.5px] transition-colors ${
                          isCompleted
                            ? "bg-emerald-500"
                            : "bg-slate-200 dark:bg-zinc-800"
                        }`}
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setErrors({});
                        onSetCurrentActivity(act.ActivityName);
                      }}
                      className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[11px] font-semibold cursor-pointer transition-all ${
                        hasStepError
                          ? "bg-rose-600 text-white ring-2 ring-rose-100 dark:ring-rose-500/30"
                          : isActive
                          ? "bg-blue-600 text-white ring-2 ring-blue-100 dark:ring-blue-500/30"
                          : isCompleted
                          ? "bg-emerald-600 text-white"
                          : "bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-slate-500 dark:text-zinc-400 hover:border-blue-400 hover:text-blue-600"
                      }`}
                      title={`Jump to ${act.ActivityName}`}
                    >
                      {hasStepError ? (
                        <AlertCircle className="w-3.5 h-3.5" />
                      ) : isCompleted ? (
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      ) : (
                        idx + 1
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setErrors({});
                        onSetCurrentActivity(act.ActivityName);
                      }}
                      className={`text-left text-[14px] leading-snug cursor-pointer flex-1 min-w-0 rounded-lg px-2 py-1 -mt-0.5 transition-colors ${
                        hasStepError
                          ? "text-rose-700 dark:text-rose-300 font-semibold bg-rose-50/70 dark:bg-rose-500/15"
                          : isActive
                          ? "text-blue-700 dark:text-blue-300 font-semibold bg-blue-50/80 dark:bg-blue-500/15"
                          : isCompleted
                          ? "text-emerald-700 dark:text-emerald-400 font-medium hover:bg-slate-100 dark:hover:bg-zinc-800/70"
                          : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100/70 dark:hover:bg-zinc-800/70"
                      }`}
                    >
                      <div className="truncate">{act.ActivityName}</div>
                      {act.RoleName && (
                        <span className="inline-block mt-0.5 text-[11px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 font-normal">
                          {act.RoleName}
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </aside>
        )}

        {/* Right Activity Form Preview */}
        <section className="flex-1 min-w-0 min-h-0 p-5 md:p-6 bg-white dark:bg-[#09090b] overflow-y-auto">
          <div className="max-w-3xl mx-auto space-y-5">
            {/* Activity Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-zinc-800">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <Badge tone="blue">{currentActivity.Type || "form"}</Badge>
                  {currentActivity.RoleName && <Badge tone="amber">{currentActivity.RoleName}</Badge>}
                </div>
                <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
                  {currentActivity.ActivityName}
                </h1>
                {currentActivity.Description && actType !== "end" && (
                  <p className="text-[14px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                    {currentActivity.Description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Button variant="outline" size="xs" onClick={handleAutoFillCurrentStep}>
                  <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" /> Fill Step
                </Button>
              </div>
            </div>

            {/* QA Route Inspector Banner */}
            {showQaMeta && nextPreview && (
              <div className="bg-slate-50/90 dark:bg-[#111114] border border-slate-200/80 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-[14px] flex flex-wrap items-center justify-between gap-2 animate-field-in">
                <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-zinc-400">
                  <GitBranch className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>
                    Next step:{" "}
                    <strong className="text-slate-900 dark:text-zinc-100">
                      {nextPreview.nextActivity?.ActivityName || "End / Submit"}
                    </strong>
                  </span>
                  <span className="text-[13px] text-slate-500 dark:text-zinc-500">
                    ({nextPreview.reason})
                  </span>
                </div>
              </div>
            )}

            {/* Prominent Validation Error Summary */}
            {errorCount > 0 && (
              <div className="bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-500/40 rounded-xl p-4 text-[14px] text-rose-900 dark:text-rose-200 space-y-1.5 animate-field-in">
                <div className="font-semibold flex items-center gap-2">
                  <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                  Please fix {errorCount} required/validation issue(s) before continuing:
                </div>
                <ul className="list-disc pl-6 space-y-1 text-rose-800 dark:text-rose-300">
                  {Object.values(errors).map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Activity Body by Type */}
            {actType === "parcelsearch" ? (
              <ParcelSearchView
                activity={currentActivity}
                values={values}
                onBulkChange={onBulkChange}
              />
            ) : actType === "required-user" ? (
              <RequireUserView
                activity={currentActivity}
                values={values}
                onBulkChange={onBulkChange}
              />
            ) : actType === "printtemplate" ? (
              <PrintTemplateInlineView
                activity={currentActivity}
                workflow={workflow}
                values={values}
                onOpenPdfCenter={(name) => onOpenPdfCenter(name)}
              />
            ) : actType === "email" ? (
              <EmailActivityView activity={currentActivity} values={values} />
            ) : actType === "signoff" ? (
              <SignoffActivityView
                activity={currentActivity}
                values={values}
                onBulkChange={onBulkChange}
              />
            ) : actType === "payment" ? (
              <PaymentActivityView
                workflow={workflow}
                values={values}
                onBulkChange={onBulkChange}
              />
            ) : actType === "generate-application-number" ? (
              <GenerateAppNumberView
                workflow={workflow}
                values={values}
                onBulkChange={onBulkChange}
              />
            ) : actType === "callworkflow" ? (
              <CallWorkflowView activity={currentActivity} />
            ) : actType === "end" || actType === "complete" || actType === "optional-complete" ? (
              <EndActivityView
                activity={currentActivity}
                onRestart={onDiscard}
                onOpenPdfCenter={() => onOpenPdfCenter()}
              />
            ) : (
              <div className="space-y-4">
                {currentActivity.HelpText && (
                  <p className="text-[14px] text-slate-600 dark:text-zinc-300 bg-slate-50 dark:bg-[#111114] border border-slate-200/70 dark:border-zinc-800 rounded-xl px-4 py-3">
                    {currentActivity.HelpText}
                  </p>
                )}
                {visibleFields.length === 0 ? (
                  <div className="border border-dashed border-slate-200 dark:border-zinc-800 rounded-xl p-6 text-center text-[14px] text-slate-500 dark:text-zinc-400">
                    No visible form fields in this activity (all fields are hidden by conditions or
                    none are defined).
                  </div>
                ) : (
                  visibleFields.map((field) => (
                    <FormFieldRenderer
                      key={field.Name}
                      field={field}
                      values={values}
                      errors={errors}
                      onChange={onChange}
                      onBulkChange={onBulkChange}
                      showQaBadges={showQaMeta}
                    />
                  ))
                )}
              </div>
            )}

            {/* Configured Routes Preview */}
            {(currentActivity.Routes?.length || 0) > 1 && (
              <div className="border border-slate-200/90 dark:border-zinc-800 rounded-xl p-4 bg-slate-50/70 dark:bg-[#111114] space-y-2.5">
                <div className="text-[14px] font-semibold text-slate-800 dark:text-zinc-200 flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  Configured Routes From This Step
                </div>
                <div className="space-y-2">
                  {currentActivity.Routes!.map((r, i) => {
                    const isMatched =
                      nextPreview?.matchedRoute?.Name === r.Name &&
                      nextPreview?.matchedRoute?.ToActivity === r.ToActivity;
                    return (
                      <div
                        key={i}
                        className={`text-[14px] px-3 py-2 rounded-lg flex items-center justify-between gap-2 border ${
                          isMatched
                            ? "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-900 dark:text-emerald-200"
                            : "bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300"
                        }`}
                      >
                        <span>
                          <strong className="text-slate-900 dark:text-zinc-100">{r.Name}</strong>{" "}
                          <ChevronRight className="inline w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />{" "}
                          <span className="font-medium">{r.ToActivity}</span>
                          {r.IsOtherwise && (
                            <span className="ml-1.5 text-[12px] text-slate-400 dark:text-zinc-500">
                              (Otherwise)
                            </span>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSetCurrentActivity(r.ToActivity)}
                          className="text-[13px] text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer shrink-0"
                        >
                          Force Jump
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Pinned Bottom Action Bar */}
      <footer className="shrink-0 px-4 py-2.5 border-t border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#111114] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="xs" onClick={handleBack}>
            <ChevronLeft className="w-4 h-4" /> Back
          </Button>
          <Button variant="ghost" size="xs" onClick={onDiscard}>
            <RotateCcw className="w-4 h-4" /> Discard
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="xs" onClick={onSaveExit}>
            <Save className="w-4 h-4" /> Save &amp; Exit
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
          </Button>
          <Button variant="primary" size="xs" onClick={handleNext}>
            {nextPreview?.nextActivity ? (
              <>
                Next <ChevronRight className="w-4 h-4" />
              </>
            ) : (
              "Submit Application"
            )}
          </Button>
        </div>
      </footer>

      {/* View Summary Modal */}
      {showSummaryModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 dark:bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111114] rounded-2xl shadow-2xl border border-slate-200 dark:border-zinc-800 max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden animate-field-in">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <h3 className="text-[18px] font-semibold text-slate-900 dark:text-zinc-100">
                  Application Summary
                </h3>
                <Badge tone="blue" className="font-mono">
                  #{applicationNumber}
                </Badge>
              </div>
              <button
                type="button"
                onClick={() => setShowSummaryModal(false)}
                className="p-1.5 rounded-lg text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4">
              {activities
                .filter((a) =>
                  flattenActivityFields(a.Fields).some(
                    (f) => values[f.Name] !== undefined && values[f.Name] !== ""
                  )
                )
                .map((act) => (
                  <div
                    key={act.ActivityName}
                    className="border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 rounded-xl p-4"
                  >
                    <div className="text-[15px] font-semibold text-blue-700 dark:text-blue-400 mb-2.5">
                      {act.ActivityName}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[14px]">
                      {flattenActivityFields(act.Fields)
                        .filter((f) => values[f.Name] !== undefined && values[f.Name] !== "")
                        .map((f) => (
                          <div
                            key={f.Name}
                            className="bg-slate-50 dark:bg-zinc-900 border border-slate-200/70 dark:border-zinc-800 px-3 py-2 rounded-lg"
                          >
                            <span className="text-slate-500 dark:text-zinc-400">
                              {f.Label || f.Name}:
                            </span>{" "}
                            <strong className="text-slate-900 dark:text-zinc-100">
                              {valueToString(values[f.Name])}
                            </strong>
                          </div>
                        ))}
                    </div>
                  </div>
                ))}
              {Object.keys(values).length === 0 && (
                <p className="text-[14px] text-slate-500 dark:text-zinc-400 text-center py-8">
                  No fields filled yet. Fill fields or click Auto-Fill All to inspect summary values.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
