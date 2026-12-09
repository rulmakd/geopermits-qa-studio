"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { ThemeSwitcher } from "./ThemeProvider";
import { Badge, Button, Card, SegmentedControl, SELECT_FIELD_CLASS } from "./ui/Primitives";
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

type PostUploadView = "editor" | "fullform" | "apply";

const SIDEBAR_STORAGE_KEY = "geopermits-qa-sidebar-collapsed";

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

interface FloatingTooltipState {
  label: string;
  top: number;
  left: number;
}

export function GeoPermitsWorkbench() {
  const [loadedWorkflows, setLoadedWorkflows] = useState<LoadedWorkflow[]>([]);
  const [activeWorkflowId, setActiveWorkflowId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>("editor");
  const [postUploadView, setPostUploadView] = useState<PostUploadView>("editor");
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
  const [floatingTooltip, setFloatingTooltip] = useState<FloatingTooltipState | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Restore remembered sidebar collapsed state cleanly on client
  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (saved === "true") {
      setSidebarCollapsed(true);
    }
  }, []);

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
        } catch {
          // Ignore storage errors
        }
      }
      setFloatingTooltip(null);
      return next;
    });
  }, []);

  // Keyboard shortcut Ctrl+B / Cmd+B to toggle sidebar like VS Code / Linear
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleSidebar]);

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

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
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
        setActiveTab(postUploadView);
        showToast(
          newlyLoaded.length === 1
            ? `Loaded "${first.fileName}" (${first.definition.Activities.length} activities)`
            : `Loaded ${newlyLoaded.length} workflow JSON files`
        );
      }
    },
    [postUploadView]
  );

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
    setShowDepartmentDirectory(false);
    setMobileMenuOpen(false);
  };

  const showCollapsedTooltip = (el: HTMLElement, label: string) => {
    if (!sidebarCollapsed) return;
    const rect = el.getBoundingClientRect();
    setFloatingTooltip({
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 8,
    });
  };

  const hideCollapsedTooltip = () => setFloatingTooltip(null);

  const applicantName = String(DEFAULT_APPLICANT_PROFILE.APPLICANT_FULL_NAME || "QA Tester");
  const applicantInitials = applicantName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  const isEdgeToEdgeIdeView =
    Boolean(activeWorkflow) &&
    !showDepartmentDirectory &&
    (activeTab === "editor" || activeTab === "apply");

  return (
    <div
      className="h-screen w-screen overflow-hidden flex flex-col bg-[#f8fafc] dark:bg-black text-slate-900 dark:text-[#EDEDED] transition-colors duration-200"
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
        <div className="fixed inset-0 z-50 bg-blue-600/10 dark:bg-[#1A1A1A] backdrop-blur-[2px] border-2 border-dashed border-blue-500 dark:border-[#525252] flex items-center justify-center pointer-events-none">
          <div className="bg-white dark:bg-[#0A0A0A] rounded-2xl shadow-xl border border-blue-100 dark:border-[#242424] px-8 py-6 text-center space-y-2">
            <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-[#1A1A1A] text-blue-600 dark:text-white flex items-center justify-center mx-auto">
              <Upload className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-[#EDEDED]">
              Drop GeoPermits Workflow JSON File(s)
            </div>
            <div className="text-xs text-slate-500 dark:text-[#888888]">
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

      {/* Compact Top Command Bar (44px) */}
      <header className="h-11 shrink-0 bg-white dark:bg-black border-b border-slate-200/90 dark:border-[#1F1F1F] px-2.5 md:px-3 flex items-center justify-between gap-2 z-30 transition-colors duration-200">
        {/* Left: Sidebar Toggle + Brand + Active Workflow Selector */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-1.5 rounded-md text-slate-600 dark:text-[#888888] hover:bg-slate-100 dark:hover:bg-[#161616] transition-colors cursor-pointer"
            aria-label="Toggle navigation"
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleSidebar}
            title={sidebarCollapsed ? "Expand sidebar (Ctrl+B)" : "Collapse sidebar (Ctrl+B)"}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden md:inline-flex p-1.5 rounded-md text-slate-500 dark:text-[#888888] hover:text-slate-900 dark:hover:text-[#EDEDED] hover:bg-slate-100 dark:hover:bg-[#161616] transition-colors cursor-pointer"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              if (loadedWorkflows.length > 0) setShowDepartmentDirectory(true);
            }}
            className="flex items-center gap-2 cursor-pointer group shrink-0 px-1"
          >
            <GeoPermitsLogo className="w-6 h-6 transition-transform duration-150 group-hover:scale-[1.03]" />
            <div className="hidden sm:flex items-center gap-1.5">
              <span className="text-[13px] font-semibold tracking-tight text-slate-900 dark:text-[#EDEDED]">
                GeoPermits
              </span>
              <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-[#141414] text-blue-700 dark:text-[#A1A1AA] border border-blue-200/70 dark:border-[#242424] text-[10px] font-medium tracking-wide">
                QA
              </span>
            </div>
          </button>

          <span className="hidden md:inline-block h-4 w-px bg-slate-200 dark:bg-[#2A2A2A] mx-1" />

          {loadedWorkflows.length > 0 ? (
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="hidden xl:flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#111111] text-slate-600 dark:text-[#888888] border border-transparent dark:border-[#242424] text-[11px] font-medium shrink-0">
                <Building2 className="w-3 h-3 text-slate-500 dark:text-[#888888]" />
                <span className="truncate max-w-[130px]">
                  {activeWorkflow?.definition.Department || "Building Dept"}
                </span>
              </div>
              <select
                value={activeWorkflow?.id || ""}
                onChange={(e) => {
                  setActiveWorkflowId(e.target.value);
                  setShowDepartmentDirectory(false);
                }}
                aria-label="Active jurisdiction or permit workflow"
                className={`text-xs font-medium rounded-md px-2 py-1 max-w-[150px] sm:max-w-[240px] md:max-w-xs truncate ${SELECT_FIELD_CLASS}`}
              >
                {loadedWorkflows.map((wf) => (
                  <option key={wf.id} value={wf.id}>
                    {wf.definition.WorkflowDescription || wf.fileName} ({wf.fileName})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#111111] border border-transparent dark:border-[#242424] text-slate-500 dark:text-[#888888] text-[11px] font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-[#737373]" />
              No Workflow Loaded
            </div>
          )}
        </div>

        {/* Right: Quick IDE Jump + Theme Switcher + Upload JSON + Compact Profile */}
        <div className="flex items-center gap-2 shrink-0">
          {activeWorkflow && (activeTab !== "editor" || showDepartmentDirectory) && (
            <Button
              variant="subtle-blue"
              size="xs"
              onClick={() => selectTab("editor")}
              title="Open Live JSON Editor"
            >
              <Braces className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Live JSON Editor</span>
            </Button>
          )}

          <ThemeSwitcher />

          <Button
            variant="primary"
            size="xs"
            onClick={() => fileInputRef.current?.click()}
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Upload JSON</span>
          </Button>

          <div className="hidden md:flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-[#242424]">
            <div
              className="w-6 h-6 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 dark:from-white dark:to-neutral-200 text-white dark:text-black text-[10px] font-semibold flex items-center justify-center shadow-2xs"
              title={`${applicantName} — QA Simulator`}
            >
              {applicantInitials || <User className="w-3.5 h-3.5" />}
            </div>
            <span className="hidden xl:inline text-xs font-medium text-slate-700 dark:text-[#EDEDED] truncate max-w-[110px]">
              {applicantName}
            </span>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 bg-slate-900/95 dark:bg-[#161616]/95 backdrop-blur-sm text-white dark:text-[#EDEDED] text-xs font-medium px-3.5 py-2 rounded-lg shadow-lg border border-slate-800 dark:border-[#242424] flex items-center gap-2 animate-field-in">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Upload Parse Error Banner */}
      {uploadError && (
        <div className="shrink-0 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-500/30 px-4 py-2 flex items-center justify-between gap-3 text-xs text-rose-800 dark:text-rose-300">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span className="truncate">{uploadError}</span>
          </div>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="text-rose-600 dark:text-rose-400 hover:text-rose-900 dark:hover:text-rose-200 p-1 rounded hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 top-11 z-30 bg-slate-900/25 dark:bg-black/60 backdrop-blur-[1px] md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Floating Tooltip for Collapsed Sidebar */}
      {sidebarCollapsed && floatingTooltip && (
        <div
          style={{ top: floatingTooltip.top, left: floatingTooltip.left }}
          className="fixed -translate-y-1/2 z-50 pointer-events-none px-2.5 py-1 rounded-md bg-slate-900 dark:bg-[#161616] text-white dark:text-[#EDEDED] border border-slate-800 dark:border-[#242424] text-[11px] font-medium shadow-lg whitespace-nowrap animate-field-in"
        >
          {floatingTooltip.label}
        </div>
      )}

      {/* Body Layout: Collapsible Left Sidebar + Full-Height Main Workspace */}
      <div className="flex-1 min-h-0 flex relative">
        <aside
          className={`${
            mobileMenuOpen ? "fixed inset-y-11 left-0 z-40 flex shadow-xl" : "hidden"
          } md:flex flex-col shrink-0 bg-white dark:bg-black border-r border-slate-200/90 dark:border-[#1F1F1F] transition-[width,background-color] duration-200 ease-out ${
            sidebarCollapsed ? "md:w-[52px]" : "w-60 md:w-[224px]"
          }`}
        >
          <div className="flex-1 min-h-0 flex flex-col p-2 space-y-4 overflow-y-auto overflow-x-hidden">
            {/* Primary Workspace Focus: Live JSON Editor */}
            <div className="space-y-0.5">
              {!sidebarCollapsed && (
                <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-[#666666]">
                  Developer IDE
                </div>
              )}
              <NavItem
                active={activeTab === "editor" && !showDepartmentDirectory}
                collapsed={sidebarCollapsed}
                onClick={() => selectTab("editor")}
                onHover={(el) => showCollapsedTooltip(el, "Live JSON Editor")}
                onLeave={hideCollapsedTooltip}
                icon={<Braces className="w-4 h-4" />}
                label="Live JSON Editor"
                badge="IDE"
              />
            </div>

            {/* Group 1: Permit & Application Forms */}
            <div className="space-y-0.5">
              {!sidebarCollapsed && (
                <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-[#666666]">
                  Workflow &amp; Forms
                </div>
              )}
              <NavItem
                active={activeTab === "apply" && !showDepartmentDirectory}
                collapsed={sidebarCollapsed}
                onClick={() => selectTab("apply")}
                onHover={(el) => showCollapsedTooltip(el, "Apply for Permit (Stepper)")}
                onLeave={hideCollapsedTooltip}
                icon={<FileCheck className="w-4 h-4" />}
                label="Apply for Permit"
              />
              <NavItem
                active={activeTab === "fullform" && !showDepartmentDirectory}
                collapsed={sidebarCollapsed}
                onClick={() => selectTab("fullform")}
                onHover={(el) => showCollapsedTooltip(el, "Full Form")}
                onLeave={hideCollapsedTooltip}
                icon={<LayoutList className="w-4 h-4" />}
                label="Full Form"
              />
              <NavItem
                active={activeTab === "applications" && !showDepartmentDirectory}
                collapsed={sidebarCollapsed}
                onClick={() => selectTab("applications")}
                onHover={(el) =>
                  showCollapsedTooltip(
                    el,
                    sessions.length > 0 ? `My Applications (${sessions.length})` : "My Applications"
                  )
                }
                onLeave={hideCollapsedTooltip}
                icon={<FolderOpen className="w-4 h-4" />}
                label="My Applications"
                badge={sessions.length > 0 ? String(sessions.length) : undefined}
              />
            </div>

            {/* Group 2: QA Inspection & Output */}
            <div className="space-y-0.5">
              {!sidebarCollapsed && (
                <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-[#666666]">
                  QA &amp; Inspection
                </div>
              )}
              <NavItem
                active={activeTab === "pdfs" && !showDepartmentDirectory}
                collapsed={sidebarCollapsed}
                onClick={() => selectTab("pdfs")}
                onHover={(el) =>
                  showCollapsedTooltip(
                    el,
                    templateCount > 0 ? `PDF Center (${templateCount})` : "PDF Center"
                  )
                }
                onLeave={hideCollapsedTooltip}
                icon={<FileText className="w-4 h-4" />}
                label="PDF Center"
                badge={templateCount > 0 ? String(templateCount) : undefined}
              />
              <NavItem
                active={activeTab === "diagnostics" && !showDepartmentDirectory}
                collapsed={sidebarCollapsed}
                onClick={() => selectTab("diagnostics")}
                onHover={(el) =>
                  showCollapsedTooltip(
                    el,
                    issueCount > 0 ? `QA Diagnostics (${issueCount})` : "QA Diagnostics"
                  )
                }
                onLeave={hideCollapsedTooltip}
                icon={<Activity className="w-4 h-4" />}
                label="QA Diagnostics"
                badge={issueCount > 0 ? String(issueCount) : undefined}
                badgeTone={
                  activeReport && activeReport.summary.errors > 0 ? "danger" : "warning"
                }
              />
              <NavItem
                active={activeTab === "map" && !showDepartmentDirectory}
                collapsed={sidebarCollapsed}
                onClick={() => selectTab("map")}
                onHover={(el) => showCollapsedTooltip(el, "Workflow Map")}
                onLeave={hideCollapsedTooltip}
                icon={<GitBranch className="w-4 h-4" />}
                label="Workflow Map"
              />
              <NavItem
                active={activeTab === "testdata" && !showDepartmentDirectory}
                collapsed={sidebarCollapsed}
                onClick={() => selectTab("testdata")}
                onHover={(el) => showCollapsedTooltip(el, "Test Data & State")}
                onLeave={hideCollapsedTooltip}
                icon={<Database className="w-4 h-4" />}
                label="Test Data & State"
              />
            </div>

            {/* Uploaded JSON Files Explorer */}
            {loadedWorkflows.length > 0 && (
              <div className="pt-3 border-t border-slate-200/80 dark:border-[#242424] space-y-1">
                {!sidebarCollapsed ? (
                  <div className="px-2 flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-[#666666] flex items-center gap-1">
                      <Layers className="w-3 h-3" /> Files ({loadedWorkflows.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowDepartmentDirectory(true);
                        setMobileMenuOpen(false);
                      }}
                      className="text-[11px] font-medium text-blue-600 dark:text-white hover:text-blue-700 dark:hover:text-neutral-200 hover:underline cursor-pointer"
                    >
                      Directory
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowDepartmentDirectory(true)}
                    onMouseEnter={(e) => showCollapsedTooltip(e.currentTarget, "Department Directory")}
                    onMouseLeave={hideCollapsedTooltip}
                    aria-label="Department Directory"
                    className="w-full flex items-center justify-center py-1.5 rounded-md text-slate-500 dark:text-[#888888] hover:bg-slate-100 dark:hover:bg-[#161616] hover:text-blue-600 dark:hover:text-white cursor-pointer transition-colors"
                  >
                    <Layers className="w-4 h-4" />
                  </button>
                )}

                <div className="space-y-0.5 max-h-56 overflow-y-auto">
                  {loadedWorkflows.map((wf) => {
                    const isSel = wf.id === activeWorkflow?.id;
                    return (
                      <div
                        key={wf.id}
                        onMouseEnter={(e) =>
                          showCollapsedTooltip(
                            e.currentTarget,
                            `${wf.fileName} (${wf.definition.Activities.length} steps)`
                          )
                        }
                        onMouseLeave={hideCollapsedTooltip}
                        onClick={() => {
                          setActiveWorkflowId(wf.id);
                          setShowDepartmentDirectory(false);
                          setMobileMenuOpen(false);
                        }}
                        className={`group flex items-center ${
                          sidebarCollapsed ? "justify-center px-1.5 py-2" : "justify-between px-2 py-1.5"
                        } gap-1.5 rounded-md text-xs cursor-pointer transition-all ${
                          isSel
                            ? "bg-blue-50/90 dark:bg-[#1A1A1A] text-blue-700 dark:text-white font-medium ring-1 ring-blue-200/70 dark:ring-[#2E2E2E]"
                            : "text-slate-600 dark:text-[#888888] hover:bg-slate-100/70 dark:hover:bg-[#161616] hover:text-slate-900 dark:hover:text-[#EDEDED]"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileJson2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isSel ? "text-blue-600 dark:text-white" : "text-slate-400 dark:text-[#666666]"
                            }`}
                          />
                          {!sidebarCollapsed && (
                            <div className="min-w-0">
                              <div className="truncate leading-tight text-[11px]">{wf.fileName}</div>
                              <div className="text-[10px] text-slate-400 dark:text-[#666666] truncate">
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
                            className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 dark:text-[#666666] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-all cursor-pointer shrink-0"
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

          {/* Desktop Sidebar Collapse Toggle Footer */}
          <div className="hidden md:flex items-center justify-between px-2.5 py-2 border-t border-slate-200/80 dark:border-[#1F1F1F] shrink-0 bg-slate-50/40 dark:bg-black">
            {!sidebarCollapsed && (
              <span className="text-[10px] text-slate-400 dark:text-[#666666] font-medium">
                Ctrl+B to toggle
              </span>
            )}
            <button
              type="button"
              onClick={toggleSidebar}
              onMouseEnter={(e) => showCollapsedTooltip(e.currentTarget, "Expand sidebar (Ctrl+B)")}
              onMouseLeave={hideCollapsedTooltip}
              title={sidebarCollapsed ? "Expand sidebar (Ctrl+B)" : "Collapse sidebar (Ctrl+B)"}
              className={`p-1 rounded-md text-slate-500 dark:text-[#888888] hover:text-slate-900 dark:hover:text-[#EDEDED] hover:bg-slate-200/70 dark:hover:bg-[#161616] transition-colors cursor-pointer ${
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
        <main
          className={`flex-1 min-w-0 min-h-0 flex flex-col bg-[#f8fafc] dark:bg-black transition-colors duration-200 ${
            isEdgeToEdgeIdeView ? "p-0 overflow-hidden" : "p-3 md:p-4 overflow-y-auto"
          }`}
        >
          {!activeWorkflow ? (
            /* Empty / Initial Upload Landing Screen */
            <div className="max-w-3xl w-full mx-auto my-auto py-4 space-y-5">
              <Card className="p-6 md:p-8 text-center space-y-5">
                <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-[#111111] border border-blue-100 dark:border-[#242424] flex items-center justify-center mx-auto shadow-2xs dark:shadow-none">
                  <FileCode2 className="w-5 h-5 text-blue-600 dark:text-[#A1A1AA]" />
                </div>

                <div className="space-y-1.5">
                  <Badge tone="blue" className="mx-auto">
                    <Sparkles className="w-3 h-3" /> 100% Client-Side QA Workbench
                  </Badge>
                  <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-[#EDEDED]">
                    GeoPermits QA Testing Tool
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-[#888888] max-w-xl mx-auto leading-relaxed">
                    Upload migrated GeoPermits workflow JSON files to edit live in Monaco alongside
                    interactive form previews, validate conditional logic &amp; fees, preview{" "}
                    <code className="text-xs font-mono bg-slate-100 dark:bg-[#111111] border border-transparent dark:border-[#242424] px-1.5 py-0.5 rounded text-slate-800 dark:text-[#EDEDED]">
                      MigrationHTMLTemplate
                    </code>{" "}
                    PDFs, and audit workflow configuration issues.
                  </p>
                </div>

                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="group border border-dashed border-slate-200 dark:border-[#2A2A2A] hover:border-blue-500 dark:hover:border-[#444444] bg-slate-50/40 dark:bg-black hover:bg-blue-50/40 dark:hover:bg-[#111111] rounded-xl p-7 transition-all duration-150 cursor-pointer space-y-2.5"
                >
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#111111] border border-transparent dark:border-[#242424] group-hover:bg-blue-100 dark:group-hover:bg-[#1A1A1A] text-slate-600 dark:text-[#888888] group-hover:text-blue-600 dark:group-hover:text-[#EDEDED] flex items-center justify-center mx-auto transition-colors">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div className="text-sm font-semibold text-slate-800 dark:text-[#EDEDED]">
                    Click to upload or drag &amp; drop GeoPermits{" "}
                    <code className="font-mono text-xs bg-slate-100 dark:bg-[#141414] border border-transparent dark:border-[#242424] px-1.5 py-0.5 rounded">.json</code>{" "}
                    files
                  </div>
                  <div className="text-xs text-slate-500 dark:text-[#888888]">
                    Supports single or multi-file batches (e.g., Commercial, Electrical, Mechanical,
                    Plumbing, Tent)
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs text-slate-600 dark:text-[#888888]">
                  <span className="font-medium">Default view after upload:</span>
                  <SegmentedControl
                    size="xs"
                    value={postUploadView}
                    onChange={setPostUploadView}
                    options={[
                      { value: "editor", label: "Live JSON Editor (Split)" },
                      { value: "fullform", label: "Full Form" },
                      { value: "apply", label: "Step-by-Step" },
                    ]}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left pt-1">
                  <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-black border border-slate-200/80 dark:border-[#242424] space-y-1.5">
                    <div className="w-7 h-7 rounded-md bg-blue-50 dark:bg-[#111111] border border-transparent dark:border-[#242424] text-blue-600 dark:text-[#A1A1AA] flex items-center justify-center">
                      <Braces className="w-3.5 h-3.5" />
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-[#EDEDED]">
                      Live JSON IDE &amp; Preview
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-[#888888] leading-relaxed">
                      Edit large workflow JSON in Monaco with resizable live form preview, Quick
                      Fixes, and inline diagnostics.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-black border border-slate-200/80 dark:border-[#242424] space-y-1.5">
                    <div className="w-7 h-7 rounded-md bg-indigo-50 dark:bg-[#111111] border border-transparent dark:border-[#242424] text-indigo-600 dark:text-[#A1A1AA] flex items-center justify-center">
                      <FileText className="w-3.5 h-3.5" />
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-[#EDEDED]">
                      PDF Layout &amp; Export
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-[#888888] leading-relaxed">
                      Live A4/Letter preview of every MigrationHTMLTemplate, logo checks, margins,
                      and PDF export.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-black border border-slate-200/80 dark:border-[#242424] space-y-1.5">
                    <div className="w-7 h-7 rounded-md bg-emerald-50 dark:bg-[#111111] border border-transparent dark:border-[#242424] text-emerald-600 dark:text-[#A1A1AA] flex items-center justify-center">
                      <Activity className="w-3.5 h-3.5" />
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-[#EDEDED]">
                      Automated QA Audit
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-[#888888] leading-relaxed">
                      Detects missing fields, broken routes, invalid conditions, formula bugs, and
                      unmapped PDF tokens.
                    </p>
                  </div>
                </div>
              </Card>
            </div>
          ) : showDepartmentDirectory ? (
            /* Department Applications Directory View */
            <div className="max-w-6xl w-full mx-auto space-y-3">
              <Card className="p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-[#242424]">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge tone="blue">
                        <Building2 className="w-3 h-3" />
                        {activeWorkflow.definition.Department || "Building Department"}
                      </Badge>
                      <Badge tone="neutral">{loadedWorkflows.length} Loaded</Badge>
                    </div>
                    <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-[#EDEDED]">
                      Department Applications Directory
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-[#888888]">
                      Select an uploaded workflow JSON to open in the Live JSON Editor, Full Form,
                      or Step-by-Step Simulator.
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

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {loadedWorkflows.map((wf) => {
                    const isCurrent = wf.id === activeWorkflow.id;
                    return (
                      <div
                        key={wf.id}
                        className={`group rounded-xl border p-3.5 transition-all duration-150 space-y-3 ${
                          isCurrent
                            ? "border-blue-300 dark:border-[#3A3A3A] bg-blue-50/30 dark:bg-[#0A0A0A] ring-1 ring-blue-200/70 dark:ring-[#2E2E2E]"
                            : "border-slate-200 dark:border-[#242424] bg-white dark:bg-black hover:border-slate-300 dark:hover:border-[#3A3A3A] hover:shadow-xs"
                        }`}
                      >
                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveWorkflowId(wf.id);
                              setShowDepartmentDirectory(false);
                              setActiveTab(postUploadView);
                            }}
                            className="text-left text-sm font-semibold text-slate-900 dark:text-[#EDEDED] hover:text-blue-600 dark:hover:text-white transition-colors cursor-pointer flex items-start justify-between gap-2 w-full"
                          >
                            <span>{wf.definition.WorkflowDescription || wf.fileName}</span>
                            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#666666] group-hover:text-blue-600 dark:group-hover:text-white shrink-0 mt-0.5" />
                          </button>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-[#888888] truncate">
                            {wf.fileName} · {wf.definition.Activities.length} activities
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <Button
                            variant="primary"
                            size="xs"
                            onClick={() => {
                              setActiveWorkflowId(wf.id);
                              setShowDepartmentDirectory(false);
                              setActiveTab("editor");
                            }}
                          >
                            <Braces className="w-3 h-3" /> JSON IDE
                          </Button>
                          <Button
                            variant="outline"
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
                            Stepper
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
              <div className="px-4 py-3 border-b border-slate-200/80 dark:border-[#242424] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-[#EDEDED]">
                    My Test Applications
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-[#888888] mt-0.5">
                    Saved &amp; submitted test runs from this browser session (client-side only).
                  </p>
                </div>
                <Badge tone="neutral">{sessions.length} run{sessions.length === 1 ? "" : "s"}</Badge>
              </div>
              {sessions.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#111111] text-slate-400 dark:text-[#666666] flex items-center justify-center mx-auto">
                    <FolderOpen className="w-5 h-5" />
                  </div>
                  <div className="text-sm font-medium text-slate-800 dark:text-[#EDEDED]">
                    No saved test runs yet
                  </div>
                  <p className="text-xs text-slate-500 dark:text-[#888888] max-w-md mx-auto">
                    Use &quot;Save &amp; Exit&quot; or submit an application in the form simulator to
                    record a test run here.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-slate-50/80 dark:bg-black/70 text-slate-500 dark:text-[#888888] border-b border-slate-200/80 dark:border-[#242424] uppercase tracking-wider text-[10px] font-semibold">
                      <tr>
                        <th className="py-2.5 px-4">App #</th>
                        <th className="py-2.5 px-4">Workflow</th>
                        <th className="py-2.5 px-4">Status</th>
                        <th className="py-2.5 px-4">Current Step</th>
                        <th className="py-2.5 px-4 text-right">Est. Fee</th>
                        <th className="py-2.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#1F1F1F]">
                      {sessions.map((s) => (
                        <tr
                          key={s.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-[#161616]/60 transition-colors"
                        >
                          <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 dark:text-[#EDEDED]">
                            {s.applicationNumber}
                          </td>
                          <td className="py-2.5 px-4 text-slate-800 dark:text-[#EDEDED] font-medium">
                            {s.workflowName}
                          </td>
                          <td className="py-2.5 px-4">
                            <Badge tone={s.status === "Submitted" ? "emerald" : "blue"}>
                              {s.status}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 dark:text-[#888888]">
                            {s.currentActivity}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-[#EDEDED]">
                            ${s.estimatedFee.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-4 text-right">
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
  onHover,
  onLeave,
  icon,
  label,
  badge,
  badgeTone = "neutral",
}: {
  active: boolean;
  collapsed?: boolean;
  onClick: () => void;
  onHover?: (el: HTMLElement) => void;
  onLeave?: () => void;
  icon: React.ReactNode;
  label: string;
  badge?: string;
  badgeTone?: "neutral" | "warning" | "danger";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={(e) => onHover?.(e.currentTarget)}
      onMouseLeave={() => onLeave?.()}
      aria-label={label}
      className={`w-full flex items-center ${
        collapsed ? "justify-center px-1.5 py-2" : "justify-between px-2.5 py-1.5"
      } rounded-md text-xs font-medium transition-all duration-150 cursor-pointer relative ${
        active
          ? "bg-blue-50 dark:bg-[#161616] text-blue-700 dark:text-[#EDEDED] font-semibold ring-1 ring-blue-200/80 dark:ring-[#242424]"
          : "text-slate-600 dark:text-[#888888] hover:bg-slate-100/80 dark:hover:bg-[#111111] hover:text-slate-900 dark:hover:text-[#EDEDED]"
      }`}
    >
      <span className="flex items-center gap-2 min-w-0">
        <span
          className={`shrink-0 ${
            active ? "text-blue-600 dark:text-white" : "text-slate-400 dark:text-[#666666]"
          }`}
        >
          {icon}
        </span>
        {!collapsed && <span className="truncate">{label}</span>}
      </span>
      {badge && !collapsed && (
        <span
          className={`px-1.5 py-0.2 rounded-full text-[10px] font-semibold tabular-nums ${
            badgeTone === "danger"
              ? "bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400"
              : badgeTone === "warning"
              ? "bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300"
              : active
              ? "bg-blue-100 dark:bg-[#222222] text-blue-700 dark:text-neutral-200"
              : "bg-slate-100 dark:bg-[#111111] text-slate-600 dark:text-[#888888]"
          }`}
        >
          {badge}
        </span>
      )}
      {badge && collapsed && (
        <span
          className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${
            badgeTone === "danger"
              ? "bg-rose-500"
              : badgeTone === "warning"
              ? "bg-amber-500"
              : "bg-blue-500 dark:bg-white"
          }`}
        />
      )}
    </button>
  );
}
