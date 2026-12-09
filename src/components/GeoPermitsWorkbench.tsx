"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Braces,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Database,
  FileCheck,
  FileCode2,
  FileJson2,
  FileText,
  FolderOpen,
  GitBranch,
  Info,
  Layers,
  LayoutList,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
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
import { AboutGeoPermitsModal, APP_VERSION, SettingsPanel } from "./SettingsPanel";
import { SingleScreenForm } from "./SingleScreenForm";
import { TestDataPanel } from "./TestDataPanel";
import { SIDEBAR_STORAGE_KEY, ThemeMode, useTheme } from "./ThemeProvider";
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
  | "editor"
  | "settings";

type PostUploadView = "editor" | "fullform" | "apply";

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
  const { theme, setTheme, preferences } = useTheme();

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
  const [filesSectionOpen, setFilesSectionOpen] = useState(true);
  const [isEditorFullscreen, setIsEditorFullscreen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [aboutModalOpen, setAboutModalOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  // Restore remembered sidebar collapsed state cleanly on client
  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (saved === "true") {
      setSidebarCollapsed(true);
    } else if (saved === null && preferences.sidebarDefaultState === "collapsed") {
      setSidebarCollapsed(true);
    }
  }, [preferences.sidebarDefaultState]);

  // Close profile dropdown on outside click or Escape
  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setProfileMenuOpen(false);
    };
    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [profileMenuOpen]);

  const setSidebarState = useCallback((collapsed: boolean) => {
    setSidebarCollapsed(collapsed);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
      } catch {
        // Ignore storage errors
      }
    }
    setFloatingTooltip(null);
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

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const activeWorkflow = useMemo(
    () => loadedWorkflows.find((w) => w.id === activeWorkflowId) || loadedWorkflows[0] || null,
    [loadedWorkflows, activeWorkflowId]
  );

  const effectiveEditorFullscreen =
    isEditorFullscreen &&
    Boolean(activeWorkflow) &&
    activeTab === "editor" &&
    !showDepartmentDirectory;

  // Keyboard shortcut Ctrl+B / Cmd+B to toggle sidebar like VS Code / Linear
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (effectiveEditorFullscreen) return;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleSidebar, effectiveEditorFullscreen]);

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
        setIsEditorFullscreen(false);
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
    setFloatingTooltip(null);
    setIsEditorFullscreen(false);
  };

  const isSidebarCompact = sidebarCollapsed && !mobileMenuOpen;

  const showCollapsedTooltip = (el: HTMLElement, label: string) => {
    if (!isSidebarCompact) return;
    const rect = el.getBoundingClientRect();
    setFloatingTooltip({
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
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
    (activeTab === "editor" ||
      activeTab === "apply" ||
      activeTab === "fullform" ||
      activeTab === "pdfs");

  const mainPadClass =
    preferences.uiDensity === "compact" ? "p-3 md:p-4" : "p-4 md:p-6";

  const themeChoices: { value: ThemeMode; label: string; icon: React.ReactNode }[] = [
    { value: "light", label: "Light", icon: <Sun className="w-3.5 h-3.5" /> },
    { value: "dark", label: "Dark", icon: <Moon className="w-3.5 h-3.5" /> },
    { value: "system", label: "System", icon: <Monitor className="w-3.5 h-3.5" /> },
  ];

  return (
    <div
      className="h-screen w-screen overflow-hidden flex flex-col bg-[#f8fafc] dark:bg-[#09090b] text-slate-900 dark:text-zinc-100 transition-colors duration-200"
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
        <div className="fixed inset-0 z-50 bg-blue-600/10 dark:bg-blue-500/15 backdrop-blur-[3px] border-2 border-dashed border-blue-500 flex items-center justify-center pointer-events-none">
          <div className="bg-white dark:bg-[#111114] rounded-2xl shadow-2xl border border-blue-200 dark:border-blue-500/40 px-10 py-8 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
              <Upload className="w-7 h-7" />
            </div>
            <div className="text-[18px] font-semibold text-slate-900 dark:text-zinc-100">
              Drop GeoPermits Workflow JSON File(s)
            </div>
            <div className="text-[14px] text-slate-500 dark:text-zinc-400">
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

      {/* Professional Top Navigation Bar (56px) */}
      {!effectiveEditorFullscreen && (
        <header className="h-14 shrink-0 bg-white dark:bg-[#0c0c0f] border-b border-slate-200/90 dark:border-zinc-800/90 px-3 md:px-4 flex items-center justify-between gap-3 z-30 transition-colors duration-200">
        {/* Left: Sidebar Toggle + Brand + Active Jurisdiction & Permit */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-2 rounded-lg text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            aria-label="Toggle navigation"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={toggleSidebar}
            title={sidebarCollapsed ? "Expand sidebar (Ctrl+B)" : "Collapse sidebar (Ctrl+B)"}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden md:inline-flex p-2 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-[18px] h-[18px]" />
            ) : (
              <PanelLeftClose className="w-[18px] h-[18px]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              if (loadedWorkflows.length > 0) {
                setShowDepartmentDirectory(true);
              } else {
                setActiveTab("editor");
              }
            }}
            className="flex items-center gap-2.5 cursor-pointer group shrink-0 pr-1"
          >
            <GeoPermitsLogo className="w-8 h-8 transition-transform duration-150 group-hover:scale-[1.03] shadow-xs rounded-lg" />
            <div className="hidden sm:flex items-center gap-2">
              <span className="text-[16px] font-bold tracking-tight text-slate-900 dark:text-zinc-100">
                GeoPermits
              </span>
              <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-500/30 text-[11px] font-semibold tracking-wide uppercase">
                QA Tool
              </span>
            </div>
          </button>

          <span className="hidden md:inline-block h-5 w-px bg-slate-200 dark:bg-zinc-800 mx-0.5" />

          {loadedWorkflows.length > 0 ? (
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100/90 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border border-slate-200/70 dark:border-zinc-800 text-[13px] font-medium shrink-0"
                title="Current Jurisdiction / Department"
              >
                <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="truncate max-w-[160px]">
                  {activeWorkflow?.definition.Department || "Building Department"}
                </span>
              </div>
              <select
                value={activeWorkflow?.id || ""}
                onChange={(e) => {
                  setActiveWorkflowId(e.target.value);
                  setShowDepartmentDirectory(false);
                }}
                aria-label="Active jurisdiction or permit workflow"
                className={`h-9 text-[14px] font-medium rounded-lg px-3 max-w-[180px] sm:max-w-[260px] md:max-w-sm truncate ${SELECT_FIELD_CLASS}`}
              >
                {loadedWorkflows.map((wf) => (
                  <option key={wf.id} value={wf.id}>
                    {wf.definition.WorkflowDescription || wf.fileName} ({wf.fileName})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="hidden sm:inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 dark:bg-zinc-900 border border-slate-200/70 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 text-[13px] font-medium">
              <span className="w-2 h-2 rounded-full bg-slate-400 dark:bg-zinc-500" />
              Ready for JSON Upload
            </div>
          )}
        </div>

        {/* Right: Primary Upload JSON CTA + Professional Profile Dropdown */}
        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            variant="primary"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Upload JSON</span>
          </Button>

          {/* Profile Avatar Dropdown */}
          <div className="relative pl-2 border-l border-slate-200 dark:border-zinc-800" ref={profileMenuRef}>
            <button
              type="button"
              onClick={() => setProfileMenuOpen((v) => !v)}
              aria-expanded={profileMenuOpen}
              aria-haspopup="menu"
              className={`flex items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors cursor-pointer ${
                profileMenuOpen
                  ? "bg-slate-100 dark:bg-zinc-800"
                  : "hover:bg-slate-100/80 dark:hover:bg-zinc-800/70"
              }`}
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-[12px] font-semibold flex items-center justify-center ring-2 ring-blue-500/20 shadow-xs shrink-0">
                {applicantInitials || <User className="w-4 h-4" />}
              </div>
              <div className="hidden xl:block text-left leading-tight">
                <div className="text-[14px] font-semibold text-slate-900 dark:text-zinc-100 truncate max-w-[130px]">
                  {applicantName}
                </div>
                <div className="text-[12px] text-slate-500 dark:text-zinc-400">
                  QA Simulator
                </div>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 dark:text-zinc-500 hidden sm:block transition-transform duration-150 ${
                  profileMenuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {profileMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-2 w-72 max-h-[calc(100vh-72px)] overflow-y-auto bg-white dark:bg-[#141418] border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-2xl shadow-slate-900/10 dark:shadow-black/60 z-50 p-2 space-y-1.5 animate-field-in"
              >
                {/* User Identity Card */}
                <div className="px-3 py-2.5 rounded-xl bg-slate-50/90 dark:bg-zinc-900/80 border border-slate-200/70 dark:border-zinc-800 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-[14px] font-semibold flex items-center justify-center shrink-0">
                    {applicantInitials || <User className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {applicantName}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="inline-flex items-center gap-1 text-[12px] font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/15 px-2 py-0.5 rounded-full">
                        <ShieldCheck className="w-3 h-3" /> QA Simulator
                      </span>
                    </div>
                  </div>
                </div>

                {/* Inline Theme Preferences */}
                <div className="px-2.5 py-2 space-y-2 border-b border-slate-100 dark:border-zinc-800">
                  <div className="text-[12px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                    Theme Preference
                  </div>
                  <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-zinc-900 p-1 rounded-lg border border-slate-200/70 dark:border-zinc-800">
                    {themeChoices.map((opt) => {
                      const active = theme === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setTheme(opt.value)}
                          className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-[13px] font-medium transition-all cursor-pointer ${
                            active
                              ? "bg-white dark:bg-zinc-800 text-blue-600 dark:text-blue-400 shadow-2xs ring-1 ring-slate-200/70 dark:ring-zinc-700"
                              : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100"
                          }`}
                        >
                          {opt.icon}
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Navigation Actions */}
                <div className="space-y-0.5 pt-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      selectTab("settings");
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg flex items-center justify-between text-[14px] text-slate-700 dark:text-zinc-200 hover:bg-slate-100/80 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Settings className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
                      <span>Settings &amp; Preferences</span>
                    </span>
                    {activeTab === "settings" && (
                      <Check className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    )}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setAboutModalOpen(true);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg flex items-center justify-between text-[14px] text-slate-700 dark:text-zinc-200 hover:bg-slate-100/80 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Info className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
                      <span>About GeoPermits QA Tool</span>
                    </span>
                  </button>
                </div>

                {/* Version Footer */}
                <div className="px-3 py-2 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between text-[12px] text-slate-400 dark:text-zinc-500">
                  <span>GeoPermits QA Workbench</span>
                  <span className="font-mono font-medium text-slate-500 dark:text-zinc-400">
                    v{APP_VERSION}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
        </header>
      )}

      {/* About Modal */}
      <AboutGeoPermitsModal
        open={aboutModalOpen}
        onClose={() => setAboutModalOpen(false)}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900/95 dark:bg-zinc-900/95 backdrop-blur-sm text-white dark:text-zinc-100 text-[14px] font-medium px-4 py-2.5 rounded-xl shadow-xl border border-slate-800 dark:border-zinc-700 flex items-center gap-2.5 animate-field-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Upload Parse Error Banner */}
      {!effectiveEditorFullscreen && uploadError && (
        <div className="shrink-0 bg-rose-50 dark:bg-rose-950/60 border-b border-rose-200 dark:border-rose-500/40 px-4 py-2.5 flex items-center justify-between gap-3 text-[14px] text-rose-800 dark:text-rose-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span className="truncate font-medium">{uploadError}</span>
          </div>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="text-rose-600 dark:text-rose-400 hover:text-rose-900 dark:hover:text-rose-200 p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Mobile Drawer Backdrop */}
      {!effectiveEditorFullscreen && mobileMenuOpen && (
        <div
          className="fixed inset-0 top-14 z-30 bg-slate-900/30 dark:bg-black/65 backdrop-blur-[2px] md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Floating Tooltip for Collapsed Sidebar */}
      {!effectiveEditorFullscreen && isSidebarCompact && floatingTooltip && (
        <div
          style={{ top: floatingTooltip.top, left: floatingTooltip.left }}
          className="fixed -translate-y-1/2 z-50 pointer-events-none px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-zinc-800 text-white dark:text-zinc-100 border border-slate-800 dark:border-zinc-700 text-[13px] font-medium shadow-xl whitespace-nowrap animate-field-in"
        >
          {floatingTooltip.label}
        </div>
      )}

      {/* Body Layout: Collapsible Left Sidebar + Full-Height Main Workspace */}
      <div className="flex-1 min-h-0 flex relative">
        {!effectiveEditorFullscreen && (
        <aside
          className={`${
            mobileMenuOpen ? "fixed inset-y-14 left-0 z-40 flex shadow-2xl" : "hidden"
          } md:flex flex-col shrink-0 bg-white dark:bg-[#0c0c0f] border-r border-slate-200/90 dark:border-zinc-800/90 transition-[width,background-color] duration-200 ease-out ${
            isSidebarCompact ? "md:w-[64px]" : "w-72 md:w-[264px]"
          }`}
        >
          <div
            onScroll={hideCollapsedTooltip}
            className="flex-1 min-h-0 flex flex-col p-3 space-y-5 overflow-y-auto overflow-x-hidden"
          >
            {/* Primary Workspace Focus: Live JSON Editor */}
            <div className="space-y-1">
              {!isSidebarCompact && (
                <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                  Developer IDE
                </div>
              )}
              <NavItem
                active={activeTab === "editor" && !showDepartmentDirectory}
                collapsed={isSidebarCompact}
                onClick={() => selectTab("editor")}
                onHover={(el) => showCollapsedTooltip(el, "Live JSON Editor")}
                onLeave={hideCollapsedTooltip}
                icon={<Braces className="w-[18px] h-[18px]" />}
                label="Live JSON Editor"
                badge="IDE"
              />
            </div>

            {/* Group 1: Permit & Application Forms */}
            <div className="space-y-1">
              {!isSidebarCompact && (
                <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                  Workflow &amp; Forms
                </div>
              )}
              <NavItem
                active={activeTab === "apply" && !showDepartmentDirectory}
                collapsed={isSidebarCompact}
                onClick={() => selectTab("apply")}
                onHover={(el) => showCollapsedTooltip(el, "Apply for Permit (Stepper)")}
                onLeave={hideCollapsedTooltip}
                icon={<FileCheck className="w-[18px] h-[18px]" />}
                label="Apply for Permit"
              />
              <NavItem
                active={activeTab === "fullform" && !showDepartmentDirectory}
                collapsed={isSidebarCompact}
                onClick={() => selectTab("fullform")}
                onHover={(el) => showCollapsedTooltip(el, "Permit Form")}
                onLeave={hideCollapsedTooltip}
                icon={<LayoutList className="w-[18px] h-[18px]" />}
                label="Permit Form"
              />
              <NavItem
                active={activeTab === "applications" && !showDepartmentDirectory}
                collapsed={isSidebarCompact}
                onClick={() => selectTab("applications")}
                onHover={(el) =>
                  showCollapsedTooltip(
                    el,
                    sessions.length > 0 ? `My Applications (${sessions.length})` : "My Applications"
                  )
                }
                onLeave={hideCollapsedTooltip}
                icon={<FolderOpen className="w-[18px] h-[18px]" />}
                label="My Applications"
                badge={sessions.length > 0 ? String(sessions.length) : undefined}
              />
            </div>

            {/* Group 2: QA Inspection & Output */}
            <div className="space-y-1">
              {!isSidebarCompact && (
                <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                  QA &amp; Inspection
                </div>
              )}
              <NavItem
                active={activeTab === "pdfs" && !showDepartmentDirectory}
                collapsed={isSidebarCompact}
                onClick={() => selectTab("pdfs")}
                onHover={(el) =>
                  showCollapsedTooltip(
                    el,
                    templateCount > 0 ? `PDF Center (${templateCount})` : "PDF Center"
                  )
                }
                onLeave={hideCollapsedTooltip}
                icon={<FileText className="w-[18px] h-[18px]" />}
                label="PDF Center"
                badge={templateCount > 0 ? String(templateCount) : undefined}
              />
              <NavItem
                active={activeTab === "diagnostics" && !showDepartmentDirectory}
                collapsed={isSidebarCompact}
                onClick={() => selectTab("diagnostics")}
                onHover={(el) =>
                  showCollapsedTooltip(
                    el,
                    issueCount > 0 ? `QA Diagnostics (${issueCount})` : "QA Diagnostics"
                  )
                }
                onLeave={hideCollapsedTooltip}
                icon={<Activity className="w-[18px] h-[18px]" />}
                label="QA Diagnostics"
                badge={issueCount > 0 ? String(issueCount) : undefined}
                badgeTone={
                  activeReport && activeReport.summary.errors > 0 ? "danger" : "warning"
                }
              />
              <NavItem
                active={activeTab === "map" && !showDepartmentDirectory}
                collapsed={isSidebarCompact}
                onClick={() => selectTab("map")}
                onHover={(el) => showCollapsedTooltip(el, "Workflow Map")}
                onLeave={hideCollapsedTooltip}
                icon={<GitBranch className="w-[18px] h-[18px]" />}
                label="Workflow Map"
              />
              <NavItem
                active={activeTab === "testdata" && !showDepartmentDirectory}
                collapsed={isSidebarCompact}
                onClick={() => selectTab("testdata")}
                onHover={(el) => showCollapsedTooltip(el, "Test Data & State")}
                onLeave={hideCollapsedTooltip}
                icon={<Database className="w-[18px] h-[18px]" />}
                label="Test Data & State"
              />
            </div>

            {/* Uploaded JSON Files Explorer */}
            {loadedWorkflows.length > 0 && (
              <div className="pt-3.5 border-t border-slate-200/80 dark:border-zinc-800 space-y-1.5">
                {!isSidebarCompact ? (
                  <div className="px-2.5 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setFilesSectionOpen((v) => !v)}
                      className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-300 flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <ChevronRight
                        className={`w-3.5 h-3.5 transition-transform duration-150 ${
                          filesSectionOpen ? "rotate-90" : ""
                        }`}
                      />
                      <Layers className="w-3.5 h-3.5" /> Files ({loadedWorkflows.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowDepartmentDirectory(true);
                        setMobileMenuOpen(false);
                        setFloatingTooltip(null);
                      }}
                      className="text-[12px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Directory
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowDepartmentDirectory(true);
                      setFloatingTooltip(null);
                    }}
                    onMouseEnter={(e) => showCollapsedTooltip(e.currentTarget, "Department Directory")}
                    onMouseLeave={hideCollapsedTooltip}
                    aria-label="Department Directory"
                    className="w-full flex items-center justify-center py-2 rounded-lg text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer transition-colors"
                  >
                    <Layers className="w-[18px] h-[18px]" />
                  </button>
                )}

                {(isSidebarCompact || filesSectionOpen) && (
                  <div className="space-y-1 max-h-56 overflow-y-auto">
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
                            setFloatingTooltip(null);
                          }}
                          className={`group flex items-center ${
                            isSidebarCompact ? "justify-center px-2 py-2.5" : "justify-between px-2.5 py-2"
                          } gap-2 rounded-lg cursor-pointer transition-all ${
                            isSel
                              ? "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-medium ring-1 ring-blue-200/80 dark:ring-blue-500/30"
                              : "text-slate-700 dark:text-zinc-300 hover:bg-slate-100/80 dark:hover:bg-zinc-800/70"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FileJson2
                              className={`w-4 h-4 shrink-0 ${
                                isSel ? "text-blue-600 dark:text-blue-400" : "text-slate-400 dark:text-zinc-500"
                              }`}
                            />
                            {!isSidebarCompact && (
                              <div className="min-w-0">
                                <div className="truncate leading-tight text-[13px] font-medium">
                                  {wf.fileName}
                                </div>
                                <div className="text-[12px] text-slate-500 dark:text-zinc-400 truncate">
                                  {wf.definition.Activities.length} steps
                                </div>
                              </div>
                            )}
                          </div>
                          {!isSidebarCompact && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setLoadedWorkflows((prev) => prev.filter((item) => item.id !== wf.id));
                                if (activeWorkflowId === wf.id) {
                                  setActiveWorkflowId(null);
                                }
                              }}
                              className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 p-1 rounded-md text-slate-400 dark:text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-all cursor-pointer shrink-0"
                              title="Remove uploaded JSON"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Preferences / Settings Section pushed toward bottom */}
            <div className="mt-auto pt-3 border-t border-slate-200/80 dark:border-zinc-800 space-y-1">
              {!isSidebarCompact && (
                <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                  Workspace
                </div>
              )}
              <NavItem
                active={activeTab === "settings" && !showDepartmentDirectory}
                collapsed={isSidebarCompact}
                onClick={() => selectTab("settings")}
                onHover={(el) => showCollapsedTooltip(el, "Settings & Preferences")}
                onLeave={hideCollapsedTooltip}
                icon={<Settings className="w-[18px] h-[18px]" />}
                label="Settings"
              />
            </div>
          </div>

          {/* Desktop Sidebar Collapse Toggle Footer */}
          <div className="hidden md:flex items-center justify-between px-3 py-2.5 border-t border-slate-200/80 dark:border-zinc-800 shrink-0 bg-slate-50/50 dark:bg-[#09090b]">
            {!isSidebarCompact && (
              <span className="text-[12px] text-slate-500 dark:text-zinc-500 font-medium">
                Press <kbd className="font-mono text-[11px] bg-slate-200/70 dark:bg-zinc-800 px-1.5 py-0.5 rounded">Ctrl+B</kbd>
              </span>
            )}
            <button
              type="button"
              onClick={toggleSidebar}
              onMouseEnter={(e) =>
                showCollapsedTooltip(e.currentTarget, "Expand sidebar (Ctrl+B)")
              }
              onMouseLeave={hideCollapsedTooltip}
              title={sidebarCollapsed ? "Expand sidebar (Ctrl+B)" : "Collapse sidebar (Ctrl+B)"}
              className={`p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer ${
                isSidebarCompact ? "mx-auto" : ""
              }`}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-[18px] h-[18px]" />
              ) : (
                <PanelLeftClose className="w-[18px] h-[18px]" />
              )}
            </button>
          </div>
        </aside>
        )}

        {/* Main Workspace Canvas */}
        <main
          className={`flex-1 min-w-0 min-h-0 flex flex-col bg-[#f8fafc] dark:bg-[#09090b] transition-colors duration-200 ${
            isEdgeToEdgeIdeView ? "p-0 overflow-hidden" : `${mainPadClass} overflow-y-auto`
          }`}
        >
          {activeTab === "settings" && !showDepartmentDirectory ? (
            <div className="space-y-4">
              {!activeWorkflow && (
                <div className="max-w-4xl mx-auto">
                  <Button variant="ghost" size="sm" onClick={() => setActiveTab("editor")}>
                    <ArrowLeft className="w-4 h-4" /> Back to Upload Workspace
                  </Button>
                </div>
              )}
              <SettingsPanel onApplySidebarState={setSidebarState} />
            </div>
          ) : !activeWorkflow ? (
            /* Premium Developer Workspace Welcome / Upload Screen */
            <div className="max-w-4xl w-full mx-auto my-auto py-4">
              <Card className="p-6 sm:p-8 lg:p-10 space-y-7">
                <div className="text-center space-y-3">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-500/15 border border-blue-200/80 dark:border-blue-500/30 text-blue-700 dark:text-blue-300 text-[13px] font-medium">
                    <Sparkles className="w-3.5 h-3.5" /> 100% Client-Side QA Workbench
                  </div>
                  <h1 className="text-[24px] sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-zinc-100 leading-tight">
                    GeoPermits QA Testing Tool
                  </h1>
                  <p className="text-[14px] sm:text-[15px] text-slate-600 dark:text-zinc-400 max-w-2xl mx-auto leading-relaxed">
                    Upload migrated GeoPermits workflow JSON files to edit live in Monaco alongside
                    interactive form previews, validate conditional logic &amp; fees, preview{" "}
                    <code className="text-[13px] font-mono bg-slate-100 dark:bg-zinc-800/90 border border-slate-200/80 dark:border-zinc-700 px-1.5 py-0.5 rounded text-slate-800 dark:text-zinc-200">
                      MigrationHTMLTemplate
                    </code>{" "}
                    PDFs, and audit workflow configuration issues.
                  </p>
                </div>

                {/* Large Drag & Drop Upload Zone */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className="group border-2 border-dashed border-slate-300/90 dark:border-zinc-700 hover:border-blue-500 dark:hover:border-blue-500 bg-slate-50/70 dark:bg-zinc-900/40 hover:bg-blue-50/40 dark:hover:bg-blue-500/5 rounded-2xl p-8 sm:p-10 transition-all duration-150 cursor-pointer text-center space-y-4"
                >
                  <div className="w-14 h-14 rounded-2xl bg-white dark:bg-zinc-800/90 border border-slate-200 dark:border-zinc-700 group-hover:border-blue-300 dark:group-hover:border-blue-500/50 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto shadow-xs transition-all group-hover:scale-105">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-[16px] font-semibold text-slate-900 dark:text-zinc-100">
                      Drag &amp; drop GeoPermits{" "}
                      <code className="font-mono text-[14px] bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 px-1.5 py-0.5 rounded text-blue-700 dark:text-blue-300">
                        .json
                      </code>{" "}
                      files here, or click to browse
                    </div>
                    <p className="text-[14px] text-slate-500 dark:text-zinc-400">
                      Supports single files or multi-permit batches (Commercial, Electrical, Mechanical, Plumbing, Tent)
                    </p>
                  </div>
                  <div>
                    <span className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 group-hover:bg-blue-700 text-white text-[14px] font-medium shadow-xs transition-colors">
                      <FileCode2 className="w-4 h-4" /> Select Workflow JSON
                    </span>
                  </div>
                </div>

                {/* Default Post-Upload View Preference */}
                <div className="flex flex-wrap items-center justify-center gap-3 text-[14px] text-slate-600 dark:text-zinc-400">
                  <span className="font-medium text-slate-700 dark:text-zinc-300">
                    Open uploaded workflow in:
                  </span>
                  <SegmentedControl
                    size="sm"
                    value={postUploadView}
                    onChange={setPostUploadView}
                    options={[
                      { value: "editor", label: "Live JSON Editor (Split)" },
                      { value: "fullform", label: "Permit Form" },
                      { value: "apply", label: "Step-by-Step" },
                    ]}
                  />
                </div>

                {/* Feature Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left pt-1">
                  <div className="p-4 rounded-xl bg-slate-50/90 dark:bg-zinc-900/60 border border-slate-200/80 dark:border-zinc-800 space-y-2 hover:border-slate-300 dark:hover:border-zinc-700 transition-colors">
                    <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/15 border border-blue-200/70 dark:border-blue-500/30 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                      <Braces className="w-4 h-4" />
                    </div>
                    <div className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
                      Live JSON IDE &amp; Preview
                    </div>
                    <p className="text-[13px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                      Edit large workflow JSON in Monaco with resizable live form preview, Quick
                      Fixes, and inline diagnostics.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50/90 dark:bg-zinc-900/60 border border-slate-200/80 dark:border-zinc-800 space-y-2 hover:border-slate-300 dark:hover:border-zinc-700 transition-colors">
                    <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
                      PDF Layout &amp; Export
                    </div>
                    <p className="text-[13px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                      Live A4/Letter preview of every MigrationHTMLTemplate, logo checks, margins,
                      and PDF export.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50/90 dark:bg-zinc-900/60 border border-slate-200/80 dark:border-zinc-800 space-y-2 hover:border-slate-300 dark:hover:border-zinc-700 transition-colors">
                    <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <Activity className="w-4 h-4" />
                    </div>
                    <div className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
                      Automated QA Audit
                    </div>
                    <p className="text-[13px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                      Detects missing fields, broken routes, invalid conditions, formula bugs, and
                      unmapped PDF tokens.
                    </p>
                  </div>
                </div>
              </Card>
            </div>
          ) : showDepartmentDirectory ? (
            /* Department Applications Directory View */
            <div className="max-w-6xl w-full mx-auto space-y-4">
              <Card className="p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-zinc-800">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <Badge tone="blue">
                        <Building2 className="w-3.5 h-3.5" />
                        {activeWorkflow.definition.Department || "Building Department"}
                      </Badge>
                      <Badge tone="neutral">{loadedWorkflows.length} Loaded</Badge>
                    </div>
                    <h2 className="text-[22px] font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
                      Department Applications Directory
                    </h2>
                    <p className="text-[14px] text-slate-600 dark:text-zinc-400">
                      Select an uploaded workflow JSON to open in the Live JSON Editor, Permit Form,
                      or Step-by-Step Simulator.
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Plus className="w-4 h-4" /> Add Another JSON
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {loadedWorkflows.map((wf) => {
                    const isCurrent = wf.id === activeWorkflow.id;
                    return (
                      <div
                        key={wf.id}
                        className={`group rounded-xl border p-4 transition-all duration-150 space-y-3.5 ${
                          isCurrent
                            ? "border-blue-400 dark:border-blue-500/60 bg-blue-50/40 dark:bg-blue-500/10 ring-1 ring-blue-200/80 dark:ring-blue-500/30"
                            : "border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 hover:border-slate-300 dark:hover:border-zinc-700 hover:shadow-xs"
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
                            className="text-left text-[16px] font-semibold text-slate-900 dark:text-zinc-100 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer flex items-start justify-between gap-2 w-full"
                          >
                            <span>{wf.definition.WorkflowDescription || wf.fileName}</span>
                            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-zinc-500 group-hover:text-blue-600 dark:group-hover:text-blue-400 shrink-0 mt-1" />
                          </button>
                          <div className="text-[13px] font-mono text-slate-500 dark:text-zinc-400 truncate">
                            {wf.fileName} · {wf.definition.Activities.length} activities
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <Button
                            variant="primary"
                            size="xs"
                            onClick={() => {
                              setActiveWorkflowId(wf.id);
                              setShowDepartmentDirectory(false);
                              setActiveTab("editor");
                            }}
                          >
                            <Braces className="w-3.5 h-3.5" /> JSON IDE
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
                            Permit Form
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
              isFullscreen={effectiveEditorFullscreen}
              onFullscreenChange={setIsEditorFullscreen}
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
            <div className="max-w-6xl w-full mx-auto space-y-4">
              <Card className="overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200/80 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="text-[22px] font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
                      My Test Applications
                    </h1>
                    <p className="text-[14px] text-slate-600 dark:text-zinc-400 mt-0.5">
                      Saved &amp; submitted test runs from this browser session (client-side only).
                    </p>
                  </div>
                  <Badge tone="neutral">
                    {sessions.length} run{sessions.length === 1 ? "" : "s"}
                  </Badge>
                </div>
                {sessions.length === 0 ? (
                  <div className="p-12 text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-zinc-800 text-slate-400 dark:text-zinc-500 flex items-center justify-center mx-auto">
                      <FolderOpen className="w-6 h-6" />
                    </div>
                    <div className="text-[17px] font-semibold text-slate-900 dark:text-zinc-100">
                      No saved test runs yet
                    </div>
                    <p className="text-[14px] text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
                      Use &quot;Save &amp; Exit&quot; or submit an application in the form simulator to
                      record a test run here.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-[14px] text-left border-collapse">
                      <thead className="bg-slate-50/90 dark:bg-zinc-900/70 text-slate-500 dark:text-zinc-400 border-b border-slate-200/80 dark:border-zinc-800 uppercase tracking-wider text-[12px] font-semibold">
                        <tr>
                          <th className="py-3 px-5">App #</th>
                          <th className="py-3 px-5">Workflow</th>
                          <th className="py-3 px-5">Status</th>
                          <th className="py-3 px-5">Current Step</th>
                          <th className="py-3 px-5 text-right">Est. Fee</th>
                          <th className="py-3 px-5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                        {sessions.map((s) => (
                          <tr
                            key={s.id}
                            className="hover:bg-slate-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                          >
                            <td className="py-3.5 px-5 font-mono font-semibold text-slate-900 dark:text-zinc-100">
                              {s.applicationNumber}
                            </td>
                            <td className="py-3.5 px-5 text-slate-800 dark:text-zinc-200 font-medium">
                              {s.workflowName}
                            </td>
                            <td className="py-3.5 px-5">
                              <Badge tone={s.status === "Submitted" ? "emerald" : "blue"}>
                                {s.status}
                              </Badge>
                            </td>
                            <td className="py-3.5 px-5 text-slate-600 dark:text-zinc-400">
                              {s.currentActivity}
                            </td>
                            <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-900 dark:text-zinc-100 font-medium">
                              ${s.estimatedFee.toFixed(2)}
                            </td>
                            <td className="py-3.5 px-5 text-right">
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
                                Resume <ArrowRight className="w-3.5 h-3.5" />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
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
        collapsed ? "justify-center px-2 py-2.5" : "justify-between px-3 py-2"
      } rounded-lg text-[15px] font-medium transition-all duration-150 cursor-pointer relative ${
        active
          ? "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-semibold ring-1 ring-blue-200/80 dark:ring-blue-500/30"
          : "text-slate-600 dark:text-zinc-400 hover:bg-slate-100/80 dark:hover:bg-zinc-800/70 hover:text-slate-900 dark:hover:text-zinc-100"
      }`}
    >
      <span className="flex items-center gap-2.5 min-w-0">
        <span
          className={`shrink-0 ${
            active ? "text-blue-600 dark:text-blue-400" : "text-slate-400 dark:text-zinc-500"
          }`}
        >
          {icon}
        </span>
        {!collapsed && <span className="truncate">{label}</span>}
      </span>
      {badge && !collapsed && (
        <span
          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums shrink-0 ${
            badgeTone === "danger"
              ? "bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300"
              : badgeTone === "warning"
              ? "bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300"
              : active
              ? "bg-blue-100 dark:bg-blue-500/25 text-blue-700 dark:text-blue-200"
              : "bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300"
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
