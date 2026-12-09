"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Braces,
  Building2,
  CheckCircle2,
  ChevronRight,
  Database,
  FileCheck,
  FileCode2,
  FileJson2,
  FileText,
  FolderOpen,
  GitBranch,
  Layers,
  LayoutList,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sparkles,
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
import { LiveJsonEditor } from "./LiveJsonEditor";
import { PdfCenter } from "./PdfCenter";
import { SingleScreenForm } from "./SingleScreenForm";
import { TestDataPanel } from "./TestDataPanel";
import { Badge, Button, Card, SegmentedControl } from "./ui/Primitives";
import { WorkflowMapPanel } from "./WorkflowMapPanel";
import { WorkflowSimulator } from "./WorkflowSimulator";

interface LoadedWorkflow {
  id: string;
  fileName: string;
  uploadedAt: string;
  originalJsonText: string;
  committedJsonText: string;
  definition: WorkflowDefinition;
}

type NavTab =
  | "apply"
  | "fullform"
  | "applications"
  | "pdfs"
  | "diagnostics"
  | "map"
  | "testdata"
  | "editor";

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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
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
          originalJsonText: text,
          committedJsonText: text,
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
    (patch: FormValues, manualCalcField?: string, workflowOverride?: WorkflowDefinition) => {
      if (!activeWorkflow) return;
      const wfId = activeWorkflow.id;
      const targetDef = workflowOverride || activeWorkflow.definition;

      const nextEdited = new Set(editedCalcByWorkflow[wfId] || []);
      if (manualCalcField) {
        nextEdited.add(manualCalcField);
        setEditedCalcByWorkflow((prev) => ({
          ...prev,
          [wfId]: [...nextEdited],
        }));
      }

      setValuesByWorkflow((prev) => {
        const current = prev[wfId] || makeInitialValues(targetDef);
        const merged = { ...current, ...patch };
        const recomputed = recomputeCalculatedValues(targetDef, merged, nextEdited);
        return { ...prev, [wfId]: recomputed };
      });
    },
    [activeWorkflow, editedCalcByWorkflow]
  );

  const handleFieldChange = (name: string, value: FormValue, isManualCalcEdit?: boolean) => {
    updateValues({ [name]: value }, isManualCalcEdit ? name : undefined);
  };

  const handleAutoFillAll = (workflowOverride?: WorkflowDefinition) => {
    if (!activeWorkflow) return;
    const targetDef = workflowOverride || activeWorkflow.definition;
    const sample = generateSampleTestData(targetDef);
    updateValues(
      {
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
      },
      undefined,
      targetDef
    );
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

  const saveSessionRecord = (
    status: WorkflowSessionRecord["status"],
    workflowOverride?: WorkflowDefinition
  ) => {
    if (!activeWorkflow) return;
    const targetDef = workflowOverride || activeWorkflow.definition;
    const appNum = String(activeValues["APPLICATION_NUMBER"] || "APP-001");
    const genNum = String(activeValues["GENERATED_APPLICATION_NUMBER"] || "");
    const fee = computeEstimatedFee(targetDef, activeValues);

    const record: WorkflowSessionRecord = {
      id: `${activeWorkflow.id}-${appNum}`,
      fileName: activeWorkflow.fileName,
      workflowName: targetDef.WorkflowDescription || activeWorkflow.fileName,
      department: targetDef.Department || "Building Department",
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

  const selectTab = (tab: NavTab) => {
    setActiveTab(tab);
    if (tab === "apply" || tab === "fullform") {
      setShowDepartmentDirectory(false);
    }
    setMobileMenuOpen(false);
  };

  const applicantName = String(DEFAULT_APPLICANT_PROFILE.APPLICANT_FULL_NAME || "QA Tester");
  const applicantInitials = applicantName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  return (
    <div
      className="min-h-screen flex flex-col bg-[#f8fafc] text-slate-900"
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
        <div className="fixed inset-0 z-50 bg-blue-600/10 backdrop-blur-[2px] border-2 border-dashed border-blue-500 flex items-center justify-center pointer-events-none">
          <div className="bg-white rounded-2xl shadow-xl border border-blue-100 px-8 py-6 text-center space-y-2">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
              <Upload className="w-6 h-6" />
            </div>
            <div className="text-sm font-semibold text-slate-900">
              Drop GeoPermits Workflow JSON File(s)
            </div>
            <div className="text-xs text-slate-500">
              Release to parse and load into your QA workspace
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

      {/* Compact Top Navigation Header */}
      <header className="h-14 bg-white/95 backdrop-blur-md border-b border-slate-200/90 px-3 md:px-5 flex items-center justify-between gap-3 sticky top-0 z-30">
        {/* Left: Mobile toggle + Brand */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Toggle navigation"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (loadedWorkflows.length > 0) setShowDepartmentDirectory(true);
            }}
            className="flex items-center gap-2.5 cursor-pointer group shrink-0"
          >
            <GeoPermitsLogo className="w-8 h-8 transition-transform duration-150 group-hover:scale-[1.03]" />
            <div className="hidden sm:block text-left leading-none">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold tracking-tight text-slate-900">
                  GeoPermits
                </span>
                <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200/70 text-[10px] font-semibold tracking-wide">
                  QA
                </span>
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5 font-medium">
                QA Testing Tool
              </div>
            </div>
          </button>

          {/* Divider */}
          <span className="hidden md:inline-block h-5 w-px bg-slate-200 mx-1" />

          {/* Current Jurisdiction / Permit Name Selector */}
          {loadedWorkflows.length > 0 ? (
            <div className="flex items-center gap-2 min-w-0">
              <div className="hidden lg:flex items-center gap-1.5 px-2 py-1 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium shrink-0">
                <Building2 className="w-3.5 h-3.5 text-slate-500" />
                <span className="truncate max-w-[140px]">
                  {activeWorkflow?.definition.Department || "Building Dept"}
                </span>
              </div>
              <div className="relative flex items-center min-w-0">
                <select
                  value={activeWorkflow?.id || ""}
                  onChange={(e) => {
                    setActiveWorkflowId(e.target.value);
                    setShowDepartmentDirectory(false);
                  }}
                  aria-label="Active jurisdiction or permit workflow"
                  className="text-xs sm:text-sm font-semibold text-slate-900 bg-slate-50/70 hover:bg-slate-100/80 border border-slate-200/90 hover:border-slate-300 rounded-lg px-2.5 py-1.5 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 cursor-pointer max-w-[190px] sm:max-w-[280px] md:max-w-xs truncate transition-all"
                >
                  {loadedWorkflows.map((wf) => (
                    <option key={wf.id} value={wf.id}>
                      {wf.definition.WorkflowDescription || wf.fileName} ({wf.fileName})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 text-xs font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
              No Workflow Loaded
            </div>
          )}
        </div>

        {/* Right: JSON Upload CTA + Profile */}
        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            variant="primary"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Upload JSON</span>
          </Button>

          <div className="hidden sm:flex items-center gap-2.5 pl-2.5 border-l border-slate-200">
            <div className="text-right leading-tight">
              <div className="text-xs font-semibold text-slate-800">{applicantName}</div>
              <div className="text-[10px] text-slate-500">QA Simulator</div>
            </div>
            <div
              className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-xs font-semibold flex items-center justify-center shadow-xs ring-2 ring-white"
              title={`${applicantName} — QA Simulator`}
            >
              {applicantInitials || <User className="w-4 h-4" />}
            </div>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900/95 backdrop-blur-sm text-white text-xs font-medium px-4 py-2.5 rounded-xl shadow-lg border border-slate-800 flex items-center gap-2 animate-field-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Upload Parse Error Banner */}
      {uploadError && (
        <div className="bg-rose-50 border-b border-rose-200 px-5 py-2.5 flex items-center justify-between gap-3 text-xs text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{uploadError}</span>
          </div>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="text-rose-600 hover:text-rose-900 p-1 rounded hover:bg-rose-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 top-14 z-30 bg-slate-900/25 backdrop-blur-[1px] md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Body Layout: Collapsible Left Sidebar + Main Workspace */}
      <div className="flex-1 flex relative">
        <aside
          className={`${
            mobileMenuOpen ? "fixed inset-y-14 left-0 z-40 flex" : "hidden"
          } md:flex flex-col shrink-0 bg-white border-r border-slate-200/90 transition-all duration-200 ${
            sidebarCollapsed ? "md:w-[68px]" : "w-64 md:w-60"
          }`}
        >
          <div className="flex-1 overflow-y-auto p-2.5 space-y-5">
            {/* Group 1: Permit & Application Forms */}
            <div className="space-y-1">
              {!sidebarCollapsed && (
                <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Workflow &amp; Forms
                </div>
              )}
              <NavItem
                active={activeTab === "apply" && !showDepartmentDirectory}
                collapsed={sidebarCollapsed}
                onClick={() => selectTab("apply")}
                icon={<FileCheck className="w-4 h-4" />}
                label="Apply for Permit"
              />
              <NavItem
                active={activeTab === "fullform" && !showDepartmentDirectory}
                collapsed={sidebarCollapsed}
                onClick={() => selectTab("fullform")}
                icon={<LayoutList className="w-4 h-4" />}
                label="Full Form"
              />
              <NavItem
                active={activeTab === "applications"}
                collapsed={sidebarCollapsed}
                onClick={() => selectTab("applications")}
                icon={<FolderOpen className="w-4 h-4" />}
                label="My Applications"
                badge={sessions.length > 0 ? String(sessions.length) : undefined}
              />
            </div>

            {/* Group 2: QA Inspection & Output */}
            <div className="space-y-1">
              {!sidebarCollapsed && (
                <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  QA &amp; Inspection
                </div>
              )}
              <NavItem
                active={activeTab === "editor" && !showDepartmentDirectory}
                collapsed={sidebarCollapsed}
                onClick={() => {
                  setActiveTab("editor");
                  setShowDepartmentDirectory(false);
                  setMobileMenuOpen(false);
                }}
                icon={<Braces className="w-4 h-4" />}
                label="Live JSON Editor"
                badge="LIVE"
              />
              <NavItem
                active={activeTab === "pdfs"}
                collapsed={sidebarCollapsed}
                onClick={() => selectTab("pdfs")}
                icon={<FileText className="w-4 h-4" />}
                label="PDF Center"
                badge={templateCount > 0 ? String(templateCount) : undefined}
              />
              <NavItem
                active={activeTab === "diagnostics"}
                collapsed={sidebarCollapsed}
                onClick={() => selectTab("diagnostics")}
                icon={<Activity className="w-4 h-4" />}
                label="QA Diagnostics"
                badge={issueCount > 0 ? String(issueCount) : undefined}
                badgeTone={
                  activeReport && activeReport.summary.errors > 0 ? "danger" : "warning"
                }
              />
              <NavItem
                active={activeTab === "map"}
                collapsed={sidebarCollapsed}
                onClick={() => selectTab("map")}
                icon={<GitBranch className="w-4 h-4" />}
                label="Workflow Map"
              />
              <NavItem
                active={activeTab === "testdata"}
                collapsed={sidebarCollapsed}
                onClick={() => selectTab("testdata")}
                icon={<Database className="w-4 h-4" />}
                label="Test Data & State"
              />
            </div>

            {/* Uploaded JSON Files Explorer */}
            {loadedWorkflows.length > 0 && (
              <div className="pt-3 border-t border-slate-200/80 space-y-1.5">
                {!sidebarCollapsed ? (
                  <div className="px-2.5 flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <Layers className="w-3 h-3" /> JSON Explorer ({loadedWorkflows.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowDepartmentDirectory(true);
                        setMobileMenuOpen(false);
                      }}
                      className="text-[11px] font-medium text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
                    >
                      Directory
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowDepartmentDirectory(true)}
                    title="Department Directory"
                    className="w-full flex items-center justify-center py-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-blue-600 cursor-pointer"
                  >
                    <Layers className="w-4 h-4" />
                  </button>
                )}

                <div className="space-y-0.5 max-h-60 overflow-y-auto pr-0.5">
                  {loadedWorkflows.map((wf) => {
                    const isSel = wf.id === activeWorkflow?.id;
                    return (
                      <div
                        key={wf.id}
                        title={`${wf.fileName} (${wf.definition.Activities.length} activities)`}
                        onClick={() => {
                          setActiveWorkflowId(wf.id);
                          setShowDepartmentDirectory(false);
                          setMobileMenuOpen(false);
                        }}
                        className={`group flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition-all ${
                          isSel
                            ? "bg-blue-50/90 text-blue-700 font-medium ring-1 ring-blue-200/70"
                            : "text-slate-600 hover:bg-slate-100/70 hover:text-slate-900"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileJson2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isSel ? "text-blue-600" : "text-slate-400"
                            }`}
                          />
                          {!sidebarCollapsed && (
                            <div className="min-w-0">
                              <div className="truncate leading-tight">{wf.fileName}</div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {wf.definition.Activities.length} steps
                              </div>
                            </div>
                          )}
                        </div>
                        {!sidebarCollapsed && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setLoadedWorkflows((prev) => prev.filter((item) => item.id !== wf.id));
                              if (activeWorkflowId === wf.id) {
                                setActiveWorkflowId(null);
                              }
                            }}
                            className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer shrink-0"
                            title="Remove uploaded JSON"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Desktop Sidebar Collapse Toggle */}
          <div className="hidden md:flex items-center justify-between p-2.5 border-t border-slate-200/80">
            {!sidebarCollapsed && (
              <span className="text-[10px] text-slate-400 font-medium px-1.5">
                Client-Side Engine
              </span>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              className={`p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer ${
                sidebarCollapsed ? "mx-auto" : ""
              }`}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>
        </aside>

        {/* Main Workspace Canvas */}
        <main className="flex-1 min-w-0 p-4 md:p-6">
          {!activeWorkflow ? (
            /* Empty / Initial Upload Landing Screen */
            <div className="max-w-3xl mx-auto mt-6 md:mt-10 space-y-6">
              <Card className="p-7 md:p-10 text-center space-y-6">
                <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center mx-auto shadow-2xs">
                  <FileCode2 className="w-7 h-7 text-blue-600" />
                </div>

                <div className="space-y-2">
                  <Badge tone="blue" className="mx-auto">
                    <Sparkles className="w-3 h-3" /> 100% Client-Side QA Workbench
                  </Badge>
                  <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                    GeoPermits QA Testing Tool
                  </h1>
                  <p className="text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
                    Upload migrated GeoPermits workflow JSON files to simulate interactive permit
                    applications, validate conditional logic &amp; fees, preview &amp; export{" "}
                    <code className="text-xs font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">
                      MigrationHTMLTemplate
                    </code>{" "}
                    PDFs, and audit workflow configuration issues.
                  </p>
                </div>

                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="group border-2 border-dashed border-slate-200 hover:border-blue-500 hover:bg-blue-50/40 rounded-2xl p-9 transition-all duration-150 cursor-pointer space-y-3"
                >
                  <div className="w-11 h-11 rounded-xl bg-slate-100 group-hover:bg-blue-100 text-slate-600 group-hover:text-blue-600 flex items-center justify-center mx-auto transition-colors">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div className="text-sm font-semibold text-slate-800">
                    Click to upload or drag &amp; drop GeoPermits{" "}
                    <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">.json</code>{" "}
                    files
                  </div>
                  <div className="text-xs text-slate-500">
                    Supports single or multi-file batches (e.g., Commercial, Electrical, Mechanical,
                    Plumbing, Tent)
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-slate-600">
                  <span className="font-medium">Default view after upload:</span>
                  <SegmentedControl
                    value={openUploadAsFullForm ? "full" : "wizard"}
                    onChange={(v) => setOpenUploadAsFullForm(v === "full")}
                    options={[
                      { value: "full", label: "Full Form (Single-Screen)" },
                      { value: "wizard", label: "Step-by-Step Wizard" },
                    ]}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left pt-2">
                  <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1.5">
                    <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                      <LayoutList className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-semibold text-slate-900">
                      Dynamic GeoPermits UI
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Simulates Parcel Search, Require User, Outlined Inputs, Tables, Formulas, and
                      Vertical Stepper.
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1.5">
                    <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-semibold text-slate-900">
                      PDF Layout &amp; Export
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Live A4/Letter preview of every MigrationHTMLTemplate, logo checks, margins,
                      and PDF export.
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1.5">
                    <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                      <Activity className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-semibold text-slate-900">
                      Automated QA Audit
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Detects missing fields, broken routes, invalid conditions, formula bugs, and
                      unmapped PDF tokens.
                    </p>
                  </div>
                </div>
              </Card>
            </div>
          ) : showDepartmentDirectory ? (
            /* Department Applications Directory View */
            <div className="max-w-5xl mx-auto space-y-4">
              <Card className="p-6 md:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200/80">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge tone="blue">
                        <Building2 className="w-3 h-3" />
                        {activeWorkflow.definition.Department || "Building Department"}
                      </Badge>
                      <Badge tone="neutral">{loadedWorkflows.length} Loaded</Badge>
                    </div>
                    <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                      Department Applications Directory
                    </h2>
                    <p className="text-xs text-slate-500">
                      Select an uploaded workflow JSON to launch the single-screen form or
                      step-by-step simulator.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Another JSON
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {loadedWorkflows.map((wf) => {
                    const isCurrent = wf.id === activeWorkflow.id;
                    return (
                      <div
                        key={wf.id}
                        className={`group rounded-xl border p-4 transition-all duration-150 space-y-3 ${
                          isCurrent
                            ? "border-blue-300 bg-blue-50/30 ring-1 ring-blue-200/70"
                            : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs"
                        }`}
                      >
                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveWorkflowId(wf.id);
                              setShowDepartmentDirectory(false);
                              setActiveTab(openUploadAsFullForm ? "fullform" : "apply");
                            }}
                            className="text-left text-sm font-semibold text-slate-900 hover:text-blue-600 transition-colors cursor-pointer flex items-start justify-between gap-2 w-full"
                          >
                            <span>{wf.definition.WorkflowDescription || wf.fileName}</span>
                            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 shrink-0 mt-0.5" />
                          </button>
                          <div className="text-[11px] font-mono text-slate-500 truncate">
                            {wf.fileName} · {wf.definition.Activities.length} activities
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <Button
                            variant="primary"
                            size="xs"
                            onClick={() => {
                              setActiveWorkflowId(wf.id);
                              setShowDepartmentDirectory(false);
                              setActiveTab("fullform");
                            }}
                          >
                            Full Form
                          </Button>
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => {
                              setActiveWorkflowId(wf.id);
                              setShowDepartmentDirectory(false);
                              setActiveTab("apply");
                            }}
                          >
                            Step-by-Step
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            </div>
          ) : activeTab === "fullform" ? (
            <SingleScreenForm
              workflow={activeWorkflow.definition}
              values={activeValues}
              applicationNumber={String(activeValues["APPLICATION_NUMBER"] || "APP-001")}
              onChange={handleFieldChange}
              onBulkChange={(patch) => updateValues(patch)}
              onAutoFillAll={() => handleAutoFillAll()}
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
          ) : activeTab === "editor" ? (
            <LiveJsonEditor
              workflowId={activeWorkflow.id}
              fileName={activeWorkflow.fileName}
              originalJsonText={activeWorkflow.originalJsonText}
              committedJsonText={activeWorkflow.committedJsonText}
              values={activeValues}
              applicationNumber={String(activeValues["APPLICATION_NUMBER"] || "APP-001")}
              onChangeField={handleFieldChange}
              onBulkChangeFields={(patch, wfOverride) => updateValues(patch, undefined, wfOverride)}
              onAutoFillAll={(wfOverride) => handleAutoFillAll(wfOverride)}
              onResetValues={handleResetWorkflow}
              onCommitWorkflowJson={(newDef, newRaw) => {
                setLoadedWorkflows((prev) =>
                  prev.map((w) =>
                    w.id === activeWorkflow.id
                      ? { ...w, definition: newDef, committedJsonText: newRaw }
                      : w
                  )
                );
                setValuesByWorkflow((prev) => {
                  const cur = prev[activeWorkflow.id] || makeInitialValues(newDef);
                  const edited = new Set(editedCalcByWorkflow[activeWorkflow.id] || []);
                  return {
                    ...prev,
                    [activeWorkflow.id]: recomputeCalculatedValues(newDef, cur, edited),
                  };
                });
                showToast(`Saved live JSON changes to "${activeWorkflow.fileName}".`);
              }}
              onOpenPdfCenter={(tplName) => {
                setPdfFocusName(tplName);
                setActiveTab("pdfs");
              }}
              onSaveSession={(status, wfOverride) => saveSessionRecord(status, wfOverride)}
            />
          ) : activeTab === "pdfs" ? (
            <PdfCenter
              workflow={activeWorkflow.definition}
              values={activeValues}
              initialTemplateName={pdfFocusName}
              onAutoFillTestValues={() => handleAutoFillAll()}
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
              onAutoFillAll={() => handleAutoFillAll()}
              onResetAll={handleResetWorkflow}
            />
          ) : (
            /* My Applications Simulated History */
            <Card className="overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    My Test Applications
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Saved &amp; submitted test runs from this browser session (client-side only).
                  </p>
                </div>
                <Badge tone="neutral">{sessions.length} run{sessions.length === 1 ? "" : "s"}</Badge>
              </div>
              {sessions.length === 0 ? (
                <div className="p-12 text-center space-y-2">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                    <FolderOpen className="w-5 h-5" />
                  </div>
                  <div className="text-sm font-medium text-slate-800">No saved test runs yet</div>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Use &quot;Save &amp; Exit&quot; or submit an application in the form simulator to
                    record a test run here.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-slate-50/80 text-slate-500 border-b border-slate-200/80 uppercase tracking-wider text-[10px] font-semibold">
                      <tr>
                        <th className="py-3 px-4">App #</th>
                        <th className="py-3 px-4">Workflow</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Current Step</th>
                        <th className="py-3 px-4 text-right">Est. Fee</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sessions.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                            {s.applicationNumber}
                          </td>
                          <td className="py-3 px-4 text-slate-800 font-medium">{s.workflowName}</td>
                          <td className="py-3 px-4">
                            <Badge tone={s.status === "Submitted" ? "emerald" : "blue"}>
                              {s.status}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-slate-600">{s.currentActivity}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                            ${s.estimatedFee.toFixed(2)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <Button
                              variant="subtle-blue"
                              size="xs"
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
                            >
                              Resume <ArrowRight className="w-3 h-3" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </main>
      </div>
    </div>
  );
}

function NavItem({
  active,
  collapsed,
  onClick,
  icon,
  label,
  badge,
  badgeTone = "neutral",
}: {
  active: boolean;
  collapsed?: boolean;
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
      title={collapsed ? label : undefined}
      className={`w-full flex items-center ${
        collapsed ? "justify-center px-2 py-2.5" : "justify-between px-2.5 py-2"
      } rounded-lg text-xs font-medium transition-all duration-150 cursor-pointer relative ${
        active
          ? "bg-blue-50/90 text-blue-700 font-semibold shadow-2xs ring-1 ring-blue-200/70"
          : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
      }`}
    >
      <span className="flex items-center gap-2.5 min-w-0">
        <span className={`shrink-0 ${active ? "text-blue-600" : "text-slate-400"}`}>{icon}</span>
        {!collapsed && <span className="truncate">{label}</span>}
      </span>
      {badge && !collapsed && (
        <span
          className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums ${
            badgeTone === "danger"
              ? "bg-rose-100 text-rose-700"
              : badgeTone === "warning"
              ? "bg-amber-100 text-amber-800"
              : active
              ? "bg-blue-100 text-blue-700"
              : "bg-slate-100 text-slate-600"
          }`}
        >
          {badge}
        </span>
      )}
      {badge && collapsed && (
        <span
          className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ${
            badgeTone === "danger"
              ? "bg-rose-500"
              : badgeTone === "warning"
              ? "bg-amber-500"
              : "bg-blue-500"
          }`}
        />
      )}
    </button>
  );
}
