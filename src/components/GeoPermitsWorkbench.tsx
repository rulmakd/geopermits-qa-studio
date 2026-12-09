"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  Building2,
  CheckCircle2,
  Database,
  FileCheck,
  FileCode2,
  FileText,
  FolderOpen,
  GitBranch,
  LayoutList,
  Menu,
  Plus,
  Trash2,
  Upload,
  User,
  X,
} from "lucide-react";
import {
  computeEstimatedFee,
  recomputeCalculatedValues,
} from "@/lib/geopermits/evaluator";
import { DEFAULT_APPLICANT_PROFILE } from "@/lib/geopermits/mockData";
import {
  FormValue,
  FormValues,
  WorkflowDefinition,
  WorkflowSessionRecord,
} from "@/lib/geopermits/types";
import {
  generateSampleTestData,
  validateWorkflowJson,
} from "@/lib/geopermits/validator";
import { DiagnosticsPanel } from "./DiagnosticsPanel";
import { GeoPermitsLogo } from "./GeoPermitsLogo";
import { PdfCenter } from "./PdfCenter";
import { SingleScreenForm } from "./SingleScreenForm";
import { TestDataPanel } from "./TestDataPanel";
import { WorkflowMapPanel } from "./WorkflowMapPanel";
import { WorkflowSimulator } from "./WorkflowSimulator";

interface LoadedWorkflow {
  id: string;
  fileName: string;
  uploadedAt: string;
  definition: WorkflowDefinition;
}

type NavTab =
  | "apply"
  | "fullform"
  | "applications"
  | "pdfs"
  | "diagnostics"
  | "map"
  | "testdata";

function makeInitialValues(def: WorkflowDefinition): FormValues {
  const prefix = def.NumberPrefix || "APP";
  const appNum = `${prefix}${Math.floor(10000 + Math.random() * 89999)}`;
  const base: FormValues = {
    APPLICATION_NUMBER: appNum,
    WORKFLOW_NAME: def.WorkflowDescription || "",
    DEPARTMENT: def.Department || "Building Department",
    ...DEFAULT_APPLICANT_PROFILE,
  };
  return recomputeCalculatedValues(def, base);
}

export function GeoPermitsWorkbench() {
  const [loadedWorkflows, setLoadedWorkflows] = useState<LoadedWorkflow[]>([]);
  const [activeWorkflowId, setActiveWorkflowId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>("apply");
  const [openUploadAsFullForm, setOpenUploadAsFullForm] = useState(true);
  const [showDepartmentDirectory, setShowDepartmentDirectory] = useState(false);

  const [valuesByWorkflow, setValuesByWorkflow] = useState<Record<string, FormValues>>({});
  const [editedCalcByWorkflow, setEditedCalcByWorkflow] = useState<Record<string, string[]>>({});
  const [currentActivityByWorkflow, setCurrentActivityByWorkflow] = useState<Record<string, string>>({});
  const [visitedByWorkflow, setVisitedByWorkflow] = useState<Record<string, string[]>>({});
  const [sessions, setSessions] = useState<WorkflowSessionRecord[]>([]);

  const [pdfFocusName, setPdfFocusName] = useState<string | undefined>(undefined);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const activeWorkflow = useMemo(
    () => loadedWorkflows.find((w) => w.id === activeWorkflowId) || loadedWorkflows[0] || null,
    [loadedWorkflows, activeWorkflowId]
  );

  const activeValues = useMemo(() => {
    if (!activeWorkflow) return {};
    return valuesByWorkflow[activeWorkflow.id] || makeInitialValues(activeWorkflow.definition);
  }, [activeWorkflow, valuesByWorkflow]);

  const activeCurrentActivity = useMemo(() => {
    if (!activeWorkflow) return "";
    return (
      currentActivityByWorkflow[activeWorkflow.id] ||
      activeWorkflow.definition.Activities?.[0]?.ActivityName ||
      ""
    );
  }, [activeWorkflow, currentActivityByWorkflow]);

  const activeVisited = useMemo(() => {
    if (!activeWorkflow) return [];
    return visitedByWorkflow[activeWorkflow.id] || [];
  }, [activeWorkflow, visitedByWorkflow]);

  const activeReport = useMemo(() => {
    if (!activeWorkflow) return null;
    return validateWorkflowJson(activeWorkflow.definition, activeWorkflow.fileName);
  }, [activeWorkflow]);

  const handleFiles = useCallback(async (fileList: FileList | File[]) => {
    setUploadError(null);
    const files = Array.from(fileList);
    const newlyLoaded: LoadedWorkflow[] = [];
    const errors: string[] = [];

    for (const file of files) {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as WorkflowDefinition;
        if (!parsed || !Array.isArray(parsed.Activities)) {
          errors.push(`"${file.name}" is valid JSON but is missing the Activities array.`);
          continue;
        }
        const id = `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        newlyLoaded.push({
          id,
          fileName: file.name,
          uploadedAt: new Date().toISOString(),
          definition: parsed,
        });
      } catch (err) {
        errors.push(
          `Failed to parse "${file.name}": ${err instanceof Error ? err.message : "Invalid JSON"}`
        );
      }
    }

    if (errors.length > 0) {
      setUploadError(errors.join(" "));
    }

    if (newlyLoaded.length > 0) {
      setLoadedWorkflows((prev) => [...prev, ...newlyLoaded]);

      setValuesByWorkflow((prev) => {
        const next = { ...prev };
        for (const wf of newlyLoaded) {
          next[wf.id] = makeInitialValues(wf.definition);
        }
        return next;
      });

      setCurrentActivityByWorkflow((prev) => {
        const next = { ...prev };
        for (const wf of newlyLoaded) {
          next[wf.id] = wf.definition.Activities?.[0]?.ActivityName || "";
        }
        return next;
      });

      const first = newlyLoaded[0];
      setActiveWorkflowId(first.id);
      setShowDepartmentDirectory(newlyLoaded.length > 1);
      setActiveTab(openUploadAsFullForm ? "fullform" : "apply");
      showToast(
        newlyLoaded.length === 1
          ? `Loaded "${first.fileName}" (${first.definition.Activities.length} activities)`
          : `Loaded ${newlyLoaded.length} workflow JSON files`
      );
    }
  }, [openUploadAsFullForm]);

  const updateValues = useCallback(
    (patch: FormValues, manualCalcField?: string) => {
      if (!activeWorkflow) return;
      const wfId = activeWorkflow.id;

      let nextEdited = new Set(editedCalcByWorkflow[wfId] || []);
      if (manualCalcField) {
        nextEdited.add(manualCalcField);
        setEditedCalcByWorkflow((prev) => ({
          ...prev,
          [wfId]: [...nextEdited],
        }));
      }

      setValuesByWorkflow((prev) => {
        const current = prev[wfId] || makeInitialValues(activeWorkflow.definition);
        const merged = { ...current, ...patch };
        const recomputed = recomputeCalculatedValues(activeWorkflow.definition, merged, nextEdited);
        return { ...prev, [wfId]: recomputed };
      });
    },
    [activeWorkflow, editedCalcByWorkflow]
  );

  const handleFieldChange = (name: string, value: FormValue, isManualCalcEdit?: boolean) => {
    updateValues({ [name]: value }, isManualCalcEdit ? name : undefined);
  };

  const handleAutoFillAll = () => {
    if (!activeWorkflow) return;
    const sample = generateSampleTestData(activeWorkflow.definition);
    updateValues({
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
    showToast("Populated sample QA test values across workflow fields.");
  };

  const handleResetWorkflow = () => {
    if (!activeWorkflow) return;
    const wfId = activeWorkflow.id;
    setEditedCalcByWorkflow((prev) => ({ ...prev, [wfId]: [] }));
    setValuesByWorkflow((prev) => ({ ...prev, [wfId]: makeInitialValues(activeWorkflow.definition) }));
    setVisitedByWorkflow((prev) => ({ ...prev, [wfId]: [] }));
    setCurrentActivityByWorkflow((prev) => ({
      ...prev,
      [wfId]: activeWorkflow.definition.Activities?.[0]?.ActivityName || "",
    }));
    showToast("Application form reset.");
  };

  const saveSessionRecord = (status: WorkflowSessionRecord["status"]) => {
    if (!activeWorkflow) return;
    const appNum = String(activeValues["APPLICATION_NUMBER"] || "APP-001");
    const genNum = String(activeValues["GENERATED_APPLICATION_NUMBER"] || "");
    const fee = computeEstimatedFee(activeWorkflow.definition, activeValues);

    const record: WorkflowSessionRecord = {
      id: `${activeWorkflow.id}-${appNum}`,
      fileName: activeWorkflow.fileName,
      workflowName: activeWorkflow.definition.WorkflowDescription || activeWorkflow.fileName,
      department: activeWorkflow.definition.Department || "Building Department",
      applicationNumber: appNum,
      generatedNumber: genNum,
      status,
      currentActivity: activeCurrentActivity,
      updatedAt: new Date().toISOString(),
      estimatedFee: fee,
      values: { ...activeValues },
    };

    setSessions((prev) => {
      const idx = prev.findIndex((s) => s.id === record.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = record;
        return copy;
      }
      return [record, ...prev];
    });
    showToast(`Application #${appNum} saved as "${status}".`);
  };

  const templateCount = useMemo(() => {
    if (!activeWorkflow) return 0;
    return (activeWorkflow.definition.Activities || []).filter(
      (a) => (a.Type || "").toLowerCase() === "printtemplate" || Boolean(a.MigrationHTMLTemplate)
    ).length;
  }, [activeWorkflow]);

  const issueCount = activeReport
    ? activeReport.summary.errors + activeReport.summary.warnings
    : 0;

  return (
    <div
      className="min-h-screen flex flex-col bg-[#f4f6f9]"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files?.length) {
          handleFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Drag overlay */}
      {isDragging && (
        <div className="fixed inset-0 z-50 bg-[#1976d2]/15 border-4 border-dashed border-[#1976d2] flex items-center justify-center pointer-events-none">
          <div className="bg-white rounded-xl shadow-xl px-8 py-6 text-center space-y-2">
            <Upload className="w-10 h-10 text-[#1976d2] mx-auto" />
            <div className="text-base font-semibold text-slate-900">
              Drop GeoPermits Workflow JSON File(s)
            </div>
          </div>
        </div>
      )}

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            handleFiles(e.target.files);
            e.target.value = "";
          }
        }}
      />

      {/* Top Header Bar (Matches GeoPermits Screenshots 1-6) */}
      <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between shadow-xs sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-1.5 rounded text-slate-600 hover:bg-slate-100"
          >
            <Menu className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setShowDepartmentDirectory(true)}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <GeoPermitsLogo className="w-10 h-10" />
            <div className="hidden sm:block text-left">
              <div className="text-xs font-bold tracking-tight text-slate-900">GeoPermits</div>
              <div className="text-[10px] font-semibold text-[#1976d2] uppercase tracking-wider">
                QA Testing Tool
              </div>
            </div>
          </button>
        </div>

        {/* Center Jurisdiction / Active Workflow Selector (matching screenshot header) */}
        <div className="flex items-center gap-2">
          {loadedWorkflows.length > 0 ? (
            <div className="flex items-center gap-2">
              <select
                value={activeWorkflow?.id || ""}
                onChange={(e) => {
                  setActiveWorkflowId(e.target.value);
                  setShowDepartmentDirectory(false);
                }}
                className="text-sm md:text-base font-semibold text-slate-800 bg-transparent border border-transparent hover:border-slate-200 rounded px-2.5 py-1 outline-none cursor-pointer max-w-[220px] sm:max-w-xs truncate"
              >
                {loadedWorkflows.map((wf) => (
                  <option key={wf.id} value={wf.id}>
                    {wf.definition.WorkflowDescription || wf.fileName} ({wf.fileName})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <span className="text-sm font-medium text-slate-500">
              No Workflow Loaded
            </span>
          )}
        </div>

        {/* Right User Profile & Upload Action */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-semibold shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Upload JSON</span>
          </button>

          <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200">
            <div className="text-right">
              <div className="text-xs font-semibold text-slate-800">
                {DEFAULT_APPLICANT_PROFILE.APPLICANT_FULL_NAME}
              </div>
              <div className="text-[10px] text-slate-500">QA Simulator</div>
            </div>
            <div className="w-9 h-9 rounded-full bg-amber-300 border border-amber-400 flex items-center justify-center text-slate-800">
              <User className="w-5 h-5" />
            </div>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {toast}
        </div>
      )}

      {/* Upload Parse Error Banner */}
      {uploadError && (
        <div className="bg-red-50 border-b border-red-200 px-6 py-3 flex items-center justify-between gap-3 text-xs text-red-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{uploadError}</span>
          </div>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="text-red-700 hover:text-red-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Body Layout: Left GeoPermits Sidebar + Main Content */}
      <div className="flex-1 flex relative">
        {/* Left Navigation Sidebar (matches GeoPermits screenshots) */}
        <aside
          className={`${
            mobileMenuOpen ? "fixed inset-y-16 left-0 z-40 block" : "hidden"
          } md:block w-56 shrink-0 bg-white border-r border-slate-200 p-3 space-y-1.5`}
        >
          <NavItem
            active={activeTab === "apply"}
            onClick={() => {
              setActiveTab("apply");
              setShowDepartmentDirectory(false);
              setMobileMenuOpen(false);
            }}
            icon={<FileCheck className="w-4 h-4" />}
            label="Apply for Permit"
          />
          <NavItem
            active={activeTab === "fullform"}
            onClick={() => {
              setActiveTab("fullform");
              setShowDepartmentDirectory(false);
              setMobileMenuOpen(false);
            }}
            icon={<LayoutList className="w-4 h-4" />}
            label="Full Form (1-Page)"
          />
          <NavItem
            active={activeTab === "applications"}
            onClick={() => {
              setActiveTab("applications");
              setMobileMenuOpen(false);
            }}
            icon={<FolderOpen className="w-4 h-4" />}
            label="My Applications"
            badge={sessions.length > 0 ? String(sessions.length) : undefined}
          />
          <NavItem
            active={activeTab === "pdfs"}
            onClick={() => {
              setActiveTab("pdfs");
              setMobileMenuOpen(false);
            }}
            icon={<FileText className="w-4 h-4" />}
            label="PDF Center"
            badge={templateCount > 0 ? String(templateCount) : undefined}
          />
          <NavItem
            active={activeTab === "diagnostics"}
            onClick={() => {
              setActiveTab("diagnostics");
              setMobileMenuOpen(false);
            }}
            icon={<Activity className="w-4 h-4" />}
            label="QA Diagnostics"
            badge={issueCount > 0 ? String(issueCount) : undefined}
            badgeTone={
              activeReport && activeReport.summary.errors > 0 ? "danger" : "warning"
            }
          />
          <NavItem
            active={activeTab === "map"}
            onClick={() => {
              setActiveTab("map");
              setMobileMenuOpen(false);
            }}
            icon={<GitBranch className="w-4 h-4" />}
            label="Workflow Map"
          />
          <NavItem
            active={activeTab === "testdata"}
            onClick={() => {
              setActiveTab("testdata");
              setMobileMenuOpen(false);
            }}
            icon={<Database className="w-4 h-4" />}
            label="Test Data & State"
          />

          {/* Uploaded Files List */}
          {loadedWorkflows.length > 0 && (
            <div className="pt-4 mt-4 border-t border-slate-200 space-y-2">
              <div className="px-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Uploaded JSONs
                </span>
                <button
                  type="button"
                  onClick={() => setShowDepartmentDirectory(true)}
                  className="text-[11px] text-[#1976d2] hover:underline cursor-pointer"
                >
                  Directory
                </button>
              </div>
              <div className="space-y-1 max-h-60 overflow-y-auto">
                {loadedWorkflows.map((wf) => {
                  const isSel = wf.id === activeWorkflow?.id;
                  return (
                    <div
                      key={wf.id}
                      className={`group flex items-center justify-between gap-1 px-2.5 py-1.5 rounded text-xs cursor-pointer ${
                        isSel
                          ? "bg-blue-50 text-[#1976d2] font-medium"
                          : "text-slate-600 hover:bg-slate-50"
                      }`}
                      onClick={() => {
                        setActiveWorkflowId(wf.id);
                        setShowDepartmentDirectory(false);
                        setMobileMenuOpen(false);
                      }}
                    >
                      <span className="truncate">{wf.fileName}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLoadedWorkflows((prev) => prev.filter((item) => item.id !== wf.id));
                          if (activeWorkflowId === wf.id) {
                            setActiveWorkflowId(null);
                          }
                        }}
                        className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="Remove uploaded JSON"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </aside>

        {/* Main Workspace Canvas */}
        <main className="flex-1 p-4 md:p-6 overflow-x-hidden">
          {!activeWorkflow ? (
            /* Empty / Initial Upload Landing Screen */
            <div className="max-w-3xl mx-auto mt-8 bg-white rounded-xl border border-slate-200 shadow-xs p-8 md:p-12 text-center space-y-6">
              <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center mx-auto">
                <FileCode2 className="w-8 h-8 text-[#1976d2]" />
              </div>
              <div className="space-y-2">
                <h1 className="text-2xl font-semibold text-slate-900">
                  GeoPermits QA Testing Tool
                </h1>
                <p className="text-sm text-slate-600 max-w-xl mx-auto">
                  Upload one or more migrated GeoPermits workflow JSON files to instantly generate the
                  interactive permit application, validate conditional logic &amp; fees, preview &amp;
                  download all <code>MigrationHTMLTemplate</code> PDFs, and inspect configuration errors —
                  100% client-side with no database required.
                </p>
              </div>

              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 hover:border-[#1976d2] hover:bg-blue-50/40 rounded-xl p-10 transition-colors cursor-pointer space-y-3"
              >
                <Upload className="w-10 h-10 text-[#1976d2] mx-auto" />
                <div className="text-sm font-semibold text-slate-800">
                  Click to upload or drag &amp; drop GeoPermits <code>.json</code> files
                </div>
                <div className="text-xs text-slate-500">
                  Supports uploading single or multiple workflows (e.g., Commercial, Electrical, Mechanical, Plumbing, Tent)
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-600">
                <span>Default view after upload:</span>
                <div className="inline-flex rounded border border-slate-300 bg-white overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenUploadAsFullForm(true)}
                    className={`px-3 py-1.5 cursor-pointer ${
                      openUploadAsFullForm
                        ? "bg-[#1976d2] text-white font-semibold"
                        : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Full Form (Single-Screen)
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenUploadAsFullForm(false)}
                    className={`px-3 py-1.5 cursor-pointer ${
                      !openUploadAsFullForm
                        ? "bg-[#1976d2] text-white font-semibold"
                        : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Step-by-Step Wizard
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left pt-2">
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-xs font-semibold text-slate-800">1. Dynamic GeoPermits UI</div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Reproduces Parcel Search, Require User, Outlined Inputs, Tables, Formulas, and Vertical Stepper.
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-xs font-semibold text-slate-800">2. PDF Layout &amp; Export</div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Live A4/Letter preview of every MigrationHTMLTemplate, logo checks, margins, and PDF download.
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-xs font-semibold text-slate-800">3. Automated QA Audit</div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Detects missing fields, broken routes, invalid conditions, formula bugs, and unmapped PDF tokens.
                  </p>
                </div>
              </div>
            </div>
          ) : showDepartmentDirectory ? (
            /* Department Applications Directory View (Matches Screenshot 1!) */
            <div className="max-w-5xl mx-auto bg-white rounded-lg border border-slate-200 shadow-xs p-6 md:p-8 space-y-6">
              <div className="border-b border-slate-200 flex items-center gap-6">
                <div className="pb-3 border-b-2 border-[#1976d2] flex flex-col items-center gap-1 text-[#1976d2]">
                  <Building2 className="w-5 h-5" />
                  <span className="text-xs font-semibold uppercase tracking-wide">
                    {activeWorkflow.definition.Department || "BUILDING"}
                  </span>
                </div>
              </div>

              <div className="space-y-4">
                <div className="text-xs text-slate-600">
                  {activeWorkflow.definition.Department || "Building Department"}
                </div>
                <h2 className="text-2xl font-light text-slate-800">
                  Uploaded Department Applications
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-y-4 gap-x-6 pt-2">
                  {loadedWorkflows.map((wf) => (
                    <div
                      key={wf.id}
                      className="border border-slate-200 rounded-md p-3.5 hover:border-[#1976d2] transition-colors space-y-2"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveWorkflowId(wf.id);
                          setShowDepartmentDirectory(false);
                          setActiveTab(openUploadAsFullForm ? "fullform" : "apply");
                        }}
                        className="text-left text-sm font-semibold text-[#1976d2] hover:underline cursor-pointer block"
                      >
                        {wf.definition.WorkflowDescription || wf.fileName}
                      </button>
                      <div className="text-[11px] text-slate-400">
                        {wf.fileName} • {wf.definition.Activities.length} activities
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveWorkflowId(wf.id);
                            setShowDepartmentDirectory(false);
                            setActiveTab("fullform");
                          }}
                          className="px-2.5 py-1 rounded bg-[#1976d2] text-white text-[11px] font-medium cursor-pointer"
                        >
                          Full Form (1-Page)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveWorkflowId(wf.id);
                            setShowDepartmentDirectory(false);
                            setActiveTab("apply");
                          }}
                          className="px-2.5 py-1 rounded border border-slate-300 text-slate-700 text-[11px] font-medium cursor-pointer"
                        >
                          Step-by-Step
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : activeTab === "fullform" ? (
            <SingleScreenForm
              workflow={activeWorkflow.definition}
              values={activeValues}
              applicationNumber={String(activeValues["APPLICATION_NUMBER"] || "APP-001")}
              onChange={handleFieldChange}
              onBulkChange={(patch) => updateValues(patch)}
              onAutoFillAll={handleAutoFillAll}
              onResetAll={handleResetWorkflow}
              onSubmitApplication={() => saveSessionRecord("Submitted")}
              onOpenPdfCenter={(tplName) => {
                setPdfFocusName(tplName);
                setActiveTab("pdfs");
              }}
            />
          ) : activeTab === "apply" ? (
            <WorkflowSimulator
              workflow={activeWorkflow.definition}
              values={activeValues}
              applicationNumber={String(activeValues["APPLICATION_NUMBER"] || "APP-001")}
              currentActivityName={activeCurrentActivity}
              visitedActivities={activeVisited}
              onSetCurrentActivity={(name) =>
                setCurrentActivityByWorkflow((prev) => ({
                  ...prev,
                  [activeWorkflow.id]: name,
                }))
              }
              onRecordVisited={(name) =>
                setVisitedByWorkflow((prev) => {
                  const list = prev[activeWorkflow.id] || [];
                  if (list.includes(name)) return prev;
                  return { ...prev, [activeWorkflow.id]: [...list, name] };
                })
              }
              onChange={handleFieldChange}
              onBulkChange={(patch) => updateValues(patch)}
              onDiscard={handleResetWorkflow}
              onSaveExit={() => saveSessionRecord("In Progress")}
              onSubmitApplication={() => saveSessionRecord("Submitted")}
              onOpenPdfCenter={(tplName) => {
                setPdfFocusName(tplName);
                setActiveTab("pdfs");
              }}
            />
          ) : activeTab === "pdfs" ? (
            <PdfCenter
              workflow={activeWorkflow.definition}
              values={activeValues}
              initialTemplateName={pdfFocusName}
              onAutoFillTestValues={handleAutoFillAll}
            />
          ) : activeTab === "diagnostics" && activeReport ? (
            <DiagnosticsPanel
              report={activeReport}
              onJumpToActivity={(actName, isTpl) => {
                if (isTpl) {
                  setPdfFocusName(actName);
                  setActiveTab("pdfs");
                } else {
                  setCurrentActivityByWorkflow((prev) => ({
                    ...prev,
                    [activeWorkflow.id]: actName,
                  }));
                  setActiveTab("apply");
                }
              }}
            />
          ) : activeTab === "map" ? (
            <WorkflowMapPanel
              workflow={activeWorkflow.definition}
              currentActivityName={activeCurrentActivity}
              onJumpToActivity={(actName) => {
                setCurrentActivityByWorkflow((prev) => ({
                  ...prev,
                  [activeWorkflow.id]: actName,
                }));
                setActiveTab("apply");
              }}
            />
          ) : activeTab === "testdata" ? (
            <TestDataPanel
              values={activeValues}
              onChangeValue={(key, val) => updateValues({ [key]: val })}
              onBulkChange={(patch) => updateValues(patch)}
              onAutoFillAll={handleAutoFillAll}
              onResetAll={handleResetWorkflow}
            />
          ) : (
            /* My Applications Simulated History */
            <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-800">
                    My Test Applications (Session History)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Saved &amp; submitted test runs from this browser session (client-side only).
                  </p>
                </div>
              </div>
              {sessions.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500">
                  No saved or submitted test applications yet. Use &quot;SAVE &amp; EXIT&quot; or complete a workflow to record a run here.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-slate-100 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4">App #</th>
                        <th className="py-2.5 px-4">Workflow</th>
                        <th className="py-2.5 px-4">Status</th>
                        <th className="py-2.5 px-4">Current Step</th>
                        <th className="py-2.5 px-4">Est. Fee</th>
                        <th className="py-2.5 px-4">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sessions.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono font-semibold text-slate-800">
                            {s.applicationNumber}
                          </td>
                          <td className="py-2.5 px-4 text-slate-800">{s.workflowName}</td>
                          <td className="py-2.5 px-4">
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-[#1976d2] font-medium">
                              {s.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">{s.currentActivity}</td>
                          <td className="py-2.5 px-4 text-slate-800">${s.estimatedFee.toFixed(2)}</td>
                          <td className="py-2.5 px-4">
                            <button
                              type="button"
                              onClick={() => {
                                const match = loadedWorkflows.find((w) => w.fileName === s.fileName);
                                if (match) {
                                  setActiveWorkflowId(match.id);
                                  setValuesByWorkflow((prev) => ({ ...prev, [match.id]: s.values }));
                                  setCurrentActivityByWorkflow((prev) => ({
                                    ...prev,
                                    [match.id]: s.currentActivity,
                                  }));
                                  setActiveTab("apply");
                                }
                              }}
                              className="text-[#1976d2] hover:underline font-medium cursor-pointer"
                            >
                              Resume
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function NavItem({
  active,
  onClick,
  icon,
  label,
  badge,
  badgeTone = "neutral",
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  badge?: string;
  badgeTone?: "neutral" | "warning" | "danger";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-r-full text-xs font-semibold transition-colors cursor-pointer ${
        active
          ? "bg-[#e8f2fc] text-slate-900"
          : "text-slate-700 hover:bg-slate-100"
      }`}
    >
      <span className="flex items-center gap-2.5">
        <span className={active ? "text-[#1976d2]" : "text-slate-500"}>{icon}</span>
        <span>{label}</span>
      </span>
      {badge && (
        <span
          className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
            badgeTone === "danger"
              ? "bg-red-100 text-red-700"
              : badgeTone === "warning"
              ? "bg-amber-100 text-amber-800"
              : "bg-slate-200 text-slate-700"
          }`}
        >
          {badge}
        </span>
      )}
    </button>
  );
}
