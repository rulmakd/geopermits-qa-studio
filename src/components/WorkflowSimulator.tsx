"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  GitBranch,
  RotateCcw,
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

interface WorkflowSimulatorProps {
  workflow: WorkflowDefinition;
  values: FormValues;
  applicationNumber: string;
  currentActivityName: string;
  visitedActivities: string[];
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
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [showFeeDetails, setShowFeeDetails] = useState(false);
  const [showQaMeta, setShowQaMeta] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [historyStack, setHistoryStack] = useState<string[]>([]);

  const activities = workflow.Activities || [];
  const currentActivity: WorkflowActivity | undefined =
    activities.find((a) => a.ActivityName === currentActivityName) || activities[0];

  // Build stepper list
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
      <div className="bg-white rounded-lg border border-slate-200 p-8 text-center text-slate-500">
        No activities found in this workflow JSON.
      </div>
    );
  }

  const actType = (currentActivity.Type || "form").toLowerCase();
  const visibleFields = (currentActivity.Fields || []).filter((f) => isFieldVisible(f, values));

  const handleNext = () => {
    // Validate required & constrained fields on form activities
    if (actType === "form" || !currentActivity.Type) {
      const validationErrors = validateActivityFields(currentActivity, values);
      if (Object.keys(validationErrors).length > 0) {
        setErrors(validationErrors);
        return;
      }
    }
    setErrors({});
    onRecordVisited(currentActivity.ActivityName);

    // Ensure generated app number gets set if passing generate-application-number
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
    <div className="bg-white rounded-lg border border-slate-200 shadow-sm flex flex-col min-h-[calc(100vh-110px)] overflow-hidden">
      {/* Top Application Card Bar (matches screenshot 2, 5, 6) */}
      <div className="px-5 py-3 border-b border-slate-200 bg-[#f8fafc] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-slate-700 font-semibold">
          <span>{workflow.WorkflowDescription || "Permit Application"}</span>
          <span className="text-slate-400">|</span>
          <span className="text-slate-600">Application # {applicationNumber}</span>
          {values["GENERATED_APPLICATION_NUMBER"] && (
            <>
              <span className="text-slate-400">|</span>
              <span className="text-emerald-700">
                Permit # {valueToString(values["GENERATED_APPLICATION_NUMBER"])}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* QA Mode Controls */}
          <div className="inline-flex rounded border border-slate-300 bg-white overflow-hidden text-[11px]">
            <button
              type="button"
              onClick={() => setQaScope("applicant")}
              className={`px-2.5 py-1 cursor-pointer ${
                qaScope === "applicant" ? "bg-[#1976d2] text-white font-medium" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Applicant Steps
            </button>
            <button
              type="button"
              onClick={() => setQaScope("full")}
              className={`px-2.5 py-1 cursor-pointer ${
                qaScope === "full" ? "bg-[#1976d2] text-white font-medium" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Full E2E QA ({activities.length})
            </button>
          </div>

          <button
            type="button"
            onClick={handleAutoFillAllWorkflow}
            title="Auto-fill all fields across the workflow with test values"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-medium cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> Auto-Fill All
          </button>

          {/* Estimated Total Pill matching screenshot */}
          <div className="inline-flex items-center gap-3 bg-white border border-slate-200 rounded px-3 py-1 shadow-xs text-xs">
            <span className="text-slate-600">
              Estimated Total: <strong className="text-slate-900">${estimatedFee.toFixed(2)}</strong>
            </span>
            <button
              type="button"
              onClick={() => setShowFeeDetails((v) => !v)}
              className="text-[#1976d2] hover:underline font-medium cursor-pointer"
            >
              View Details
            </button>
          </div>

          <button
            type="button"
            onClick={onDiscard}
            title="Discard and reset"
            className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Fee Breakdown Banner if toggled */}
      {showFeeDetails && (
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-3 text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="space-x-4">
            <span className="font-semibold text-slate-700">Fee Summary:</span>
            <span>Subtotal: ${Number(values["FeeSubtotal"] || 0).toFixed(2)}</span>
            <span>Estimated Total: ${estimatedFee.toFixed(2)}</span>
            {values["RECEIPT_NUMBER"] && (
              <span className="text-emerald-700">
                Paid: ${valueToString(values["TOTAL_FEES_PAID"])} (Receipt {valueToString(values["RECEIPT_NUMBER"])})
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowFeeDetails(false)}
            className="text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            Close
          </button>
        </div>
      )}

      {/* Main Two-Column Body: Vertical Stepper + Active Form */}
      <div className="flex-1 flex flex-col md:flex-row">
        {/* Left Vertical Stepper (matching screenshots 2-6) */}
        <aside className="w-full md:w-64 lg:w-72 border-b md:border-b-0 md:border-r border-slate-200 bg-white p-4 flex flex-col gap-4 max-h-[340px] md:max-h-[calc(100vh-230px)] overflow-y-auto">
          <button
            type="button"
            onClick={() => setShowSummaryModal(true)}
            className="w-fit px-4 py-2 rounded bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-semibold shadow-xs cursor-pointer"
          >
            View Summary
          </button>

          <div className="relative pl-1 space-y-0">
            {stepperActivities.map((act, idx) => {
              const isActive = act.ActivityName === currentActivity.ActivityName;
              const isVisited = visitedActivities.includes(act.ActivityName) && !isActive;
              const isLast = idx === stepperActivities.length - 1;

              return (
                <div key={act.ActivityName} className="relative flex items-start gap-3 pb-4">
                  {/* Connecting Vertical Line */}
                  {!isLast && (
                    <span
                      className={`absolute left-[11px] top-6 bottom-0 w-[1.5px] ${
                        isVisited ? "bg-[#2e7d32]" : "bg-[#bbdefb]"
                      }`}
                    />
                  )}
                  {/* Circle Indicator */}
                  <button
                    type="button"
                    onClick={() => {
                      setErrors({});
                      onSetCurrentActivity(act.ActivityName);
                    }}
                    className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[11px] cursor-pointer transition-colors ${
                      isActive
                        ? "bg-[#1976d2] text-white shadow-xs"
                        : isVisited
                        ? "bg-[#2e7d32] text-white"
                        : "bg-[#e3f2fd] text-[#64b5f6] hover:bg-[#bbdefb]"
                    }`}
                    title={`Jump to ${act.ActivityName}`}
                  >
                    {isVisited ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : null}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setErrors({});
                      onSetCurrentActivity(act.ActivityName);
                    }}
                    className={`text-left text-xs leading-snug pt-0.5 cursor-pointer hover:underline ${
                      isActive
                        ? "font-semibold text-[#1976d2]"
                        : isVisited
                        ? "text-[#2e7d32] font-medium"
                        : "text-[#64b5f6]"
                    }`}
                  >
                    <div>{act.ActivityName}</div>
                    {act.RoleName && (
                      <span className="inline-block mt-0.5 text-[10px] px-1.5 py-0 rounded bg-slate-100 text-slate-500">
                        {act.RoleName}
                      </span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Right Activity Content Area */}
        <section className="flex-1 p-6 md:p-8 bg-white overflow-y-auto max-h-[calc(100vh-230px)]">
          <div className="max-w-3xl mx-auto space-y-6">
            {/* Activity Header + QA Inspector Toggle */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-2xl font-normal text-slate-800">{currentActivity.ActivityName}</h2>
                {currentActivity.Description && actType !== "end" && (
                  <p className="text-sm text-slate-600 mt-1">{currentActivity.Description}</p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAutoFillCurrentStep}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#1976d2]" /> Fill Step
                </button>
                <button
                  type="button"
                  onClick={() => setShowQaMeta((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded border text-xs font-medium cursor-pointer ${
                    showQaMeta
                      ? "bg-slate-800 text-white border-slate-800"
                      : "bg-white text-slate-600 border-slate-300"
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" /> QA Trace
                </button>
              </div>
            </div>

            {/* QA Route & Type Inspector Banner */}
            {showQaMeta && (
              <div className="bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-slate-600">
                  <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-mono text-[11px]">
                    Type: {currentActivity.Type || "form"}
                  </span>
                  {currentActivity.RoleName && (
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px]">
                      Role: {currentActivity.RoleName}
                    </span>
                  )}
                  {nextPreview && (
                    <span className="inline-flex items-center gap-1 text-slate-700">
                      <GitBranch className="w-3.5 h-3.5 text-[#1976d2]" />
                      Next:{" "}
                      <strong>{nextPreview.nextActivity?.ActivityName || "End / Submit"}</strong>
                      <span className="text-slate-400">({nextPreview.reason})</span>
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Validation Error Summary */}
            {Object.keys(errors).length > 0 && (
              <div className="bg-red-50 border border-red-200 rounded-md p-3 text-xs text-red-700">
                <strong>Please fix {Object.keys(errors).length} required/validation issue(s) before continuing:</strong>
                <ul className="list-disc pl-5 mt-1 space-y-0.5">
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
              <div className="space-y-5">
                {currentActivity.HelpText && (
                  <p className="text-sm text-slate-600">{currentActivity.HelpText}</p>
                )}
                {visibleFields.length === 0 ? (
                  <div className="border border-dashed border-slate-300 rounded p-6 text-center text-xs text-slate-500">
                    No visible form fields in this activity (all fields are hidden by conditions or none are defined).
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

            {/* If multiple conditional routes exist, show QA branch preview */}
            {(currentActivity.Routes?.length || 0) > 1 && (
              <div className="border border-slate-200 rounded-md p-3 bg-slate-50 space-y-1.5">
                <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5 text-[#1976d2]" /> Configured Routes From This Step
                </div>
                <div className="space-y-1">
                  {currentActivity.Routes!.map((r, i) => {
                    const isMatched = nextPreview?.matchedRoute?.Name === r.Name && nextPreview?.matchedRoute?.ToActivity === r.ToActivity;
                    return (
                      <div
                        key={i}
                        className={`text-xs px-2.5 py-1.5 rounded flex items-center justify-between ${
                          isMatched ? "bg-emerald-50 border border-emerald-200 text-emerald-900" : "bg-white border border-slate-200 text-slate-600"
                        }`}
                      >
                        <span>
                          <strong>{r.Name}</strong> <ChevronRight className="inline w-3 h-3" />{" "}
                          {r.ToActivity}
                          {r.IsOtherwise && " (Default / Otherwise)"}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSetCurrentActivity(r.ToActivity)}
                          className="text-[11px] text-[#1976d2] hover:underline cursor-pointer"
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

      {/* Sticky Bottom Action Bar (matching screenshot 6: BACK, DISCARD, SAVE & EXIT, NEXT) */}
      <footer className="px-6 py-3.5 border-t border-slate-200 bg-[#fafafa] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBack}
            className="px-5 py-2 rounded bg-[#e0e0e0] hover:bg-[#d5d5d5] text-slate-800 text-xs font-semibold tracking-wide uppercase cursor-pointer"
          >
            BACK
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className="px-5 py-2 rounded bg-[#e0e0e0] hover:bg-[#d5d5d5] text-slate-800 text-xs font-semibold tracking-wide uppercase inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> DISCARD
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onSaveExit}
            className="px-5 py-2 rounded bg-[#e0e0e0] hover:bg-[#d5d5d5] text-slate-800 text-xs font-semibold tracking-wide uppercase inline-flex items-center gap-1.5 cursor-pointer"
          >
            SAVE & EXIT <ChevronDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            className="px-6 py-2 rounded bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-semibold tracking-wide uppercase shadow-xs cursor-pointer"
          >
            {nextPreview?.nextActivity ? "NEXT" : "SUBMIT"}
          </button>
        </div>
      </footer>

      {/* View Summary Modal */}
      {showSummaryModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-800">
                Application Summary — {workflow.WorkflowDescription} (#{applicationNumber})
              </h3>
              <button
                type="button"
                onClick={() => setShowSummaryModal(false)}
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4">
              {activities
                .filter((a) => flattenActivityFields(a.Fields).some((f) => values[f.Name] !== undefined && values[f.Name] !== ""))
                .map((act) => (
                  <div key={act.ActivityName} className="border border-slate-200 rounded p-3">
                    <div className="text-xs font-semibold text-[#1976d2] mb-2">{act.ActivityName}</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {flattenActivityFields(act.Fields)
                        .filter((f) => values[f.Name] !== undefined && values[f.Name] !== "")
                        .map((f) => (
                          <div key={f.Name} className="bg-slate-50 px-2.5 py-1.5 rounded">
                            <span className="text-slate-500">{f.Label || f.Name}:</span>{" "}
                            <strong className="text-slate-800">{valueToString(values[f.Name])}</strong>
                          </div>
                        ))}
                    </div>
                  </div>
                ))}
              {Object.keys(values).length === 0 && (
                <p className="text-sm text-slate-500 text-center py-6">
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
