"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  GitBranch,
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
      <Card className="p-8 text-center text-xs text-slate-500">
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
    <div className="h-full min-h-0 flex flex-col bg-white overflow-hidden">
      {/* Compact Simulator Header Toolbar */}
      <div className="shrink-0 px-3 py-2 border-b border-slate-200/80 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => setStepsOpen((v) => !v)}
            title={stepsOpen ? "Collapse workflow steps" : "Expand workflow steps"}
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
              stepsOpen
                ? "bg-blue-50 border-blue-200 text-blue-700"
                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            {stepsOpen ? (
              <PanelLeftClose className="w-3.5 h-3.5" />
            ) : (
              <PanelLeftOpen className="w-3.5 h-3.5" />
            )}
            <span>
              Steps ({currentStepIdx >= 0 ? currentStepIdx + 1 : 1}/{stepperActivities.length})
            </span>
          </button>

          <h2 className="text-xs sm:text-sm font-semibold text-slate-900 truncate max-w-[180px] sm:max-w-xs">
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

        <div className="flex flex-wrap items-center gap-1.5">
          <SegmentedControl
            size="xs"
            value={qaScope}
            onChange={setQaScope}
            options={[
              { value: "applicant", label: "Applicant" },
              { value: "full", label: `Full E2E (${activities.length})` },
            ]}
          />

          <Button variant="subtle-blue" size="xs" onClick={handleAutoFillAllWorkflow}>
            <Sparkles className="w-3 h-3" /> Auto-Fill All
          </Button>

          <div className="inline-flex items-center gap-2 bg-white border border-slate-200 rounded-md px-2 py-1 text-[11px] h-7">
            <span className="text-slate-500">
              Est.{" "}
              <strong className="text-slate-900 font-semibold tabular-nums">
                ${estimatedFee.toFixed(2)}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => setShowFeeDetails((v) => !v)}
              className="text-blue-600 hover:text-blue-700 font-medium cursor-pointer"
            >
              {showFeeDetails ? "Hide" : "Details"}
            </button>
          </div>

          <button
            type="button"
            onClick={onDiscard}
            title="Discard and reset"
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Collapsible Fee Summary Banner */}
      {showFeeDetails && (
        <div className="shrink-0 bg-blue-50/50 border-b border-blue-100 px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2 animate-field-in">
          <div className="flex flex-wrap items-center gap-4 text-slate-700">
            <span className="font-semibold text-slate-900">Fee Summary</span>
            <span>
              Subtotal:{" "}
              <strong className="tabular-nums">${Number(values["FeeSubtotal"] || 0).toFixed(2)}</strong>
            </span>
            <span>
              Estimated Total:{" "}
              <strong className="tabular-nums">${estimatedFee.toFixed(2)}</strong>
            </span>
            {values["RECEIPT_NUMBER"] && (
              <span className="text-emerald-700 font-medium">
                Paid: ${valueToString(values["TOTAL_FEES_PAID"])} (Receipt{" "}
                {valueToString(values["RECEIPT_NUMBER"])})
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowFeeDetails(false)}
            className="text-slate-500 hover:text-slate-800 cursor-pointer text-[11px] font-medium"
          >
            Close
          </button>
        </div>
      )}

      {/* Two-Column Body: Collapsible Activity Stepper Left + Form Preview Right */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {stepsOpen && (
          <aside className="w-full md:w-56 lg:w-64 shrink-0 border-b md:border-b-0 md:border-r border-slate-200/80 bg-slate-50/50 p-2.5 flex flex-col gap-2 max-h-[220px] md:max-h-none overflow-y-auto">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Workflow Steps ({stepperActivities.length})
              </span>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="xs" onClick={() => setShowSummaryModal(true)}>
                  Summary
                </Button>
                <button
                  type="button"
                  onClick={() => setStepsOpen(false)}
                  title="Collapse steps"
                  className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="relative space-y-0">
              {stepperActivities.map((act, idx) => {
                const isActive = act.ActivityName === currentActivity.ActivityName;
                const isCompleted = visitedActivities.includes(act.ActivityName) && !isActive;
                const hasStepError = isActive && errorCount > 0;
                const isLast = idx === stepperActivities.length - 1;

                return (
                  <div key={`${act.ActivityName}-${idx}`} className="relative flex items-start gap-2 pb-3">
                    {!isLast && (
                      <span
                        className={`absolute left-[10px] top-5 bottom-0 w-[1.5px] transition-colors ${
                          isCompleted ? "bg-emerald-500" : "bg-slate-200"
                        }`}
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setErrors({});
                        onSetCurrentActivity(act.ActivityName);
                      }}
                      className={`relative z-10 w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-[10px] font-semibold cursor-pointer transition-all ${
                        hasStepError
                          ? "bg-rose-600 text-white ring-2 ring-rose-100"
                          : isActive
                          ? "bg-blue-600 text-white ring-2 ring-blue-100"
                          : isCompleted
                          ? "bg-emerald-600 text-white"
                          : "bg-white border border-slate-300 text-slate-500 hover:border-blue-400 hover:text-blue-600"
                      }`}
                      title={`Jump to ${act.ActivityName}`}
                    >
                      {hasStepError ? (
                        <AlertCircle className="w-3 h-3" />
                      ) : isCompleted ? (
                        <Check className="w-3 h-3 stroke-[2.5]" />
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
                      className={`text-left text-[11px] leading-snug pt-0.5 cursor-pointer flex-1 min-w-0 rounded px-1.5 py-0.5 -mt-0.5 transition-colors ${
                        hasStepError
                          ? "text-rose-700 font-semibold bg-rose-50/70"
                          : isActive
                          ? "text-blue-700 font-semibold bg-blue-50/80"
                          : isCompleted
                          ? "text-emerald-700 font-medium hover:bg-slate-100"
                          : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/70"
                      }`}
                    >
                      <div className="truncate">{act.ActivityName}</div>
                      {act.RoleName && (
                        <span className="inline-block mt-0.5 text-[10px] px-1 py-0 rounded bg-slate-200/70 text-slate-600 font-normal">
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

        {/* Right Activity Form Preview — Single Clean Scroll Area */}
        <section className="flex-1 min-w-0 min-h-0 p-4 md:p-5 bg-white overflow-y-auto">
          <div className="max-w-3xl mx-auto space-y-4">
            {/* Activity Header */}
            <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <Badge tone="blue">{currentActivity.Type || "form"}</Badge>
                  {currentActivity.RoleName && <Badge tone="amber">{currentActivity.RoleName}</Badge>}
                </div>
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900">
                  {currentActivity.ActivityName}
                </h2>
                {currentActivity.Description && actType !== "end" && (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {currentActivity.Description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {!stepsOpen && (
                  <Button variant="outline" size="xs" onClick={() => setShowSummaryModal(true)}>
                    Summary
                  </Button>
                )}
                <Button variant="outline" size="xs" onClick={handleAutoFillCurrentStep}>
                  <Sparkles className="w-3 h-3 text-blue-600" /> Fill Step
                </Button>
                <Button
                  variant={showQaMeta ? "secondary" : "outline"}
                  size="xs"
                  onClick={() => setShowQaMeta((v) => !v)}
                >
                  <Eye className="w-3 h-3" /> QA Trace
                </Button>
              </div>
            </div>

            {/* QA Route Inspector Banner */}
            {showQaMeta && nextPreview && (
              <div className="bg-slate-50/90 border border-slate-200/80 rounded-lg px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 animate-field-in">
                <div className="flex flex-wrap items-center gap-2 text-slate-600">
                  <GitBranch className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>
                    Next step:{" "}
                    <strong className="text-slate-900">
                      {nextPreview.nextActivity?.ActivityName || "End / Submit"}
                    </strong>
                  </span>
                  <span className="text-slate-400">({nextPreview.reason})</span>
                </div>
              </div>
            )}

            {/* Validation Error Summary */}
            {errorCount > 0 && (
              <div className="bg-rose-50 border border-rose-200 rounded-lg p-3 text-xs text-rose-800 space-y-1 animate-field-in">
                <div className="font-semibold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  Please fix {errorCount} required/validation issue(s) before continuing:
                </div>
                <ul className="list-disc pl-5 space-y-0.5 text-rose-700">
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
              <div className="space-y-3.5">
                {currentActivity.HelpText && (
                  <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/70 rounded-lg px-3 py-2">
                    {currentActivity.HelpText}
                  </p>
                )}
                {visibleFields.length === 0 ? (
                  <div className="border border-dashed border-slate-200 rounded-lg p-5 text-center text-xs text-slate-500">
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
              <div className="border border-slate-200/90 rounded-lg p-3 bg-slate-50/70 space-y-2">
                <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5 text-blue-600" />
                  Configured Routes From This Step
                </div>
                <div className="space-y-1.5">
                  {currentActivity.Routes!.map((r, i) => {
                    const isMatched =
                      nextPreview?.matchedRoute?.Name === r.Name &&
                      nextPreview?.matchedRoute?.ToActivity === r.ToActivity;
                    return (
                      <div
                        key={i}
                        className={`text-xs px-2.5 py-1.5 rounded-md flex items-center justify-between gap-2 border ${
                          isMatched
                            ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                            : "bg-white border-slate-200 text-slate-600"
                        }`}
                      >
                        <span>
                          <strong className="text-slate-900">{r.Name}</strong>{" "}
                          <ChevronRight className="inline w-3 h-3 text-slate-400" />{" "}
                          <span className="font-medium">{r.ToActivity}</span>
                          {r.IsOtherwise && (
                            <span className="ml-1 text-[11px] text-slate-400">(Otherwise)</span>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSetCurrentActivity(r.ToActivity)}
                          className="text-[11px] text-blue-600 hover:underline font-medium cursor-pointer shrink-0"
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
      <footer className="shrink-0 px-3.5 py-2 border-t border-slate-200/80 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="xs" onClick={handleBack}>
            <ChevronLeft className="w-3.5 h-3.5" /> Back
          </Button>
          <Button variant="ghost" size="xs" onClick={onDiscard}>
            <RotateCcw className="w-3.5 h-3.5" /> Discard
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="xs" onClick={onSaveExit}>
            <Save className="w-3.5 h-3.5" /> Save &amp; Exit
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </Button>
          <Button variant="primary" size="xs" onClick={handleNext}>
            {nextPreview?.nextActivity ? (
              <>
                Next <ChevronRight className="w-3.5 h-3.5" />
              </>
            ) : (
              "Submit Application"
            )}
          </Button>
        </div>
      </footer>

      {/* View Summary Modal */}
      {showSummaryModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden animate-field-in">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">Application Summary</h3>
                <Badge tone="blue" className="font-mono">
                  #{applicationNumber}
                </Badge>
              </div>
              <button
                type="button"
                onClick={() => setShowSummaryModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3.5">
              {activities
                .filter((a) =>
                  flattenActivityFields(a.Fields).some(
                    (f) => values[f.Name] !== undefined && values[f.Name] !== ""
                  )
                )
                .map((act) => (
                  <div key={act.ActivityName} className="border border-slate-200 rounded-xl p-3.5">
                    <div className="text-xs font-semibold text-blue-700 mb-2">
                      {act.ActivityName}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {flattenActivityFields(act.Fields)
                        .filter((f) => values[f.Name] !== undefined && values[f.Name] !== "")
                        .map((f) => (
                          <div key={f.Name} className="bg-slate-50 px-2.5 py-1.5 rounded-lg">
                            <span className="text-slate-500">{f.Label || f.Name}:</span>{" "}
                            <strong className="text-slate-900">{valueToString(values[f.Name])}</strong>
                          </div>
                        ))}
                    </div>
                  </div>
                ))}
              {Object.keys(values).length === 0 && (
                <p className="text-xs text-slate-500 text-center py-8">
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
