"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Editor, { loader, OnMount } from "@monaco-editor/react";
import type * as MonacoTypes from "monaco-editor";
import {
  AlertCircle,
  AlertTriangle,
  Braces,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Columns2,
  Download,
  Eye,
  FileDown,
  FileText,
  FolderCog,
  Info,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Moon,
  MoreHorizontal,
  PanelLeft,
  PanelRight,
  Redo2,
  Replace,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Sun,
  Undo2,
  Wand2,
  WrapText,
  X,
} from "lucide-react";
import { recomputeCalculatedValues } from "@/lib/geopermits/evaluator";
import {
  generateQuickFixes,
  LocatedIssue,
  QuickFixProposal,
  validateGeoPermitsJsonText,
} from "@/lib/geopermits/jsonEditorEngine";
import { defineGeoPermitsMonacoTheme } from "@/lib/geopermits/monacoTheme";
import { FormValue, FormValues, WorkflowDefinition } from "@/lib/geopermits/types";
import { LivePdfHtmlEditor } from "./LivePdfHtmlEditor";
import { QuickFixModal } from "./QuickFixModal";
import { SingleScreenForm } from "./SingleScreenForm";
import { useTheme } from "./ThemeProvider";
import { DropdownMenu, DropdownMenuSection, DropdownTriggerButton } from "./ui/DropdownMenu";
import { Badge, Button, Card, INPUT_FIELD_CLASS, SegmentedControl } from "./ui/Primitives";
import { ResizableSplitPane } from "./ui/ResizableSplitPane";
import { WorkflowSimulator } from "./WorkflowSimulator";

loader.config({ paths: { vs: "/vs" } });

type EditorMainTab = "json" | "form" | "pdf" | "validation";
type SplitMode = "split" | "editor" | "preview";
type FormPreviewMode = "full" | "wizard";

interface LiveJsonEditorProps {
  workflowId: string;
  fileName: string;
  originalJsonText: string;
  committedJsonText: string;
  values: FormValues;
  applicationNumber: string;
  isFullscreen?: boolean;
  onFullscreenChange?: (fullscreen: boolean) => void;
  onChangeField: (name: string, value: FormValue, isManualCalcEdit?: boolean) => void;
  onBulkChangeFields: (patch: FormValues, workflowOverride?: WorkflowDefinition) => void;
  onAutoFillAll: (workflowOverride?: WorkflowDefinition) => void;
  onResetValues: () => void;
  onCommitWorkflowJson: (newDefinition: WorkflowDefinition, newRawJson: string) => void;
  onOpenPdfCenter: (activityName?: string) => void;
  onSaveSession: (status: "In Progress" | "Submitted", workflowOverride?: WorkflowDefinition) => void;
}

export function LiveJsonEditor({
  workflowId,
  fileName,
  originalJsonText,
  committedJsonText,
  values,
  applicationNumber,
  isFullscreen: controlledFullscreen,
  onFullscreenChange,
  onChangeField,
  onBulkChangeFields,
  onAutoFillAll,
  onResetValues,
  onCommitWorkflowJson,
  onOpenPdfCenter,
  onSaveSession,
}: LiveJsonEditorProps) {
  const { resolvedTheme, preferences } = useTheme();
  const storageKey = `geopermits-qa-json-draft:${workflowId}`;

  const [jsonText, setJsonText] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem(storageKey);
      if (saved && saved.trim()) return saved;
    }
    return committedJsonText;
  });

  const [debouncedText, setDebouncedText] = useState<string>(jsonText);
  const [activeTab, setActiveTab] = useState<EditorMainTab>("json");
  const [splitMode, setSplitMode] = useState<SplitMode>("split");
  const [formPreviewMode, setFormPreviewMode] = useState<FormPreviewMode>("full");
  const [editorThemeOverride, setEditorThemeOverride] = useState<"light" | "dark" | null>(null);
  const [internalFullscreen, setInternalFullscreen] = useState<boolean>(false);
  const isFullscreen = controlledFullscreen ?? internalFullscreen;
  const setIsFullscreen = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      const resolved = typeof next === "function" ? next(isFullscreen) : next;
      if (onFullscreenChange) {
        onFullscreenChange(resolved);
      } else {
        setInternalFullscreen(resolved);
      }
    },
    [isFullscreen, onFullscreenChange]
  );
  const [wordWrap, setWordWrap] = useState<boolean>(false);
  const [showMinimap, setShowMinimap] = useState<boolean>(true);
  const [problemsOpen, setProblemsOpen] = useState<boolean>(false);
  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({ line: 1, col: 1 });

  // Reset per-editor override whenever global or preferred editor theme changes
  useEffect(() => {
    setEditorThemeOverride(null);
  }, [resolvedTheme, preferences.editorTheme]);

  const effectiveEditorBase: "light" | "dark" =
    editorThemeOverride ??
    (preferences.editorTheme === "system" ? resolvedTheme : preferences.editorTheme);
  const monacoThemeName =
    effectiveEditorBase === "dark" ? "geopermits-dark" : "geopermits-light";

  const editorFontSize = preferences.editorFontSize || 15;
  const editorLineHeight = Math.round(editorFontSize * 1.6);

  // Undo / Redo stack for programmatic edits & quick fixes
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const lastTrackedTextRef = useRef<string>(jsonText);

  // Quick Fix state
  const [activeFixProposal, setActiveFixProposal] = useState<QuickFixProposal | null>(null);

  // Save As modal state
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [customFileName, setCustomFileName] = useState(fileName);

  // Validation filter state
  const [valSeverityFilter, setValSeverityFilter] = useState<"all" | "error" | "warning" | "info">("all");
  const [valQuery, setValQuery] = useState("");

  // Step-by-step preview state
  const [wizardActivityName, setWizardActivityName] = useState<string>("");
  const [wizardVisited, setWizardVisited] = useState<string[]>([]);

  // Last known valid workflow so form preview never vanishes while typing
  const [lastValidWorkflow, setLastValidWorkflow] = useState<WorkflowDefinition | null>(() => {
    try {
      return JSON.parse(committedJsonText) as WorkflowDefinition;
    } catch {
      return null;
    }
  });

  const editorRef = useRef<MonacoTypes.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof MonacoTypes | null>(null);

  // Reset editor buffer when switching to a different uploaded workflow file
  useEffect(() => {
    let initial = committedJsonText;
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem(`geopermits-qa-json-draft:${workflowId}`);
      if (saved && saved.trim()) initial = saved;
    }
    setJsonText(initial);
    setDebouncedText(initial);
    lastTrackedTextRef.current = initial;
    setUndoStack([]);
    setRedoStack([]);
    setCustomFileName(fileName);
    try {
      const parsed = JSON.parse(initial) as WorkflowDefinition;
      setLastValidWorkflow(parsed);
      setWizardActivityName(parsed.Activities?.[0]?.ActivityName || "");
    } catch {
      try {
        const fallback = JSON.parse(committedJsonText) as WorkflowDefinition;
        setLastValidWorkflow(fallback);
      } catch {
        setLastValidWorkflow(null);
      }
    }
  }, [workflowId, committedJsonText, fileName]);

  // Re-layout Monaco when layout dimensions change
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      editorRef.current?.layout();
    });
    const timer = setTimeout(() => {
      editorRef.current?.layout();
    }, 60);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [isFullscreen, splitMode, activeTab, problemsOpen]);

  // Debounce JSON parsing & validation for smooth large-file editing
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedText(jsonText);
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(storageKey, jsonText);
        } catch {
          // Ignore quota errors on very large JSON files
        }
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [jsonText, storageKey]);

  // Run syntax + GeoPermits validation on debounced text
  const validation = useMemo(
    () => validateGeoPermitsJsonText(debouncedText, fileName),
    [debouncedText, fileName]
  );

  // Update lastValidWorkflow whenever syntax & structure are valid
  useEffect(() => {
    if (validation.validSyntax && validation.parsed && Array.isArray(validation.parsed.Activities)) {
      setLastValidWorkflow(validation.parsed);
      if (
        !wizardActivityName ||
        !validation.parsed.Activities.some((a) => a.ActivityName === wizardActivityName)
      ) {
        setWizardActivityName(validation.parsed.Activities[0]?.ActivityName || "");
      }
    }
  }, [validation, wizardActivityName]);

  // Push Monaco diagnostics markers whenever validation updates
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;
    const model = editor.getModel();
    if (!model) return;

    const markers: MonacoTypes.editor.IMarkerData[] = validation.issues.map((issue) => ({
      severity:
        issue.severity === "error"
          ? monaco.MarkerSeverity.Error
          : issue.severity === "warning"
          ? monaco.MarkerSeverity.Warning
          : monaco.MarkerSeverity.Info,
      message: `${issue.title}: ${issue.message}`,
      startLineNumber: issue.line,
      startColumn: issue.column,
      endLineNumber: issue.endLine,
      endColumn: issue.endColumn,
    }));

    monaco.editor.setModelMarkers(model, "geopermits-qa", markers);
  }, [validation]);

  // Recompute calculated fields against live edited workflow while preserving compatible entered values
  const liveValues = useMemo(() => {
    if (!lastValidWorkflow) return values;
    return recomputeCalculatedValues(lastValidWorkflow, values);
  }, [lastValidWorkflow, values]);

  const hasUnsavedChanges = jsonText !== committedJsonText;
  const differsFromOriginal = jsonText !== originalJsonText;

  const fileStats = useMemo(() => {
    const lineCount = jsonText ? jsonText.split("\n").length : 1;
    const sizeKb = Math.max(0.1, Math.round((jsonText.length / 1024) * 10) / 10);
    return { lineCount, sizeKb };
  }, [jsonText]);

  const applyNewJsonText = useCallback(
    (nextText: string, recordUndo = true) => {
      if (recordUndo && nextText !== jsonText) {
        setUndoStack((prev) => [...prev.slice(-39), jsonText]);
        setRedoStack([]);
      }
      lastTrackedTextRef.current = nextText;
      setJsonText(nextText);
    },
    [jsonText]
  );

  const handleEditorChange = (val: string | undefined) => {
    const next = val ?? "";
    const prev = lastTrackedTextRef.current;
    if (next !== prev) {
      if (Math.abs(next.length - prev.length) > 15 || next.split("\n").length !== prev.split("\n").length) {
        setUndoStack((s) => [...s.slice(-39), prev]);
        setRedoStack([]);
        lastTrackedTextRef.current = next;
      }
    }
    setJsonText(next);
  };

  const handleUndo = () => {
    if (undoStack.length > 0) {
      const prevText = undoStack[undoStack.length - 1];
      setUndoStack((s) => s.slice(0, -1));
      setRedoStack((r) => [...r, jsonText]);
      lastTrackedTextRef.current = prevText;
      setJsonText(prevText);
      return;
    }
    editorRef.current?.trigger("toolbar", "undo", null);
  };

  const handleRedo = () => {
    if (redoStack.length > 0) {
      const nextText = redoStack[redoStack.length - 1];
      setRedoStack((r) => r.slice(0, -1));
      setUndoStack((s) => [...s, jsonText]);
      lastTrackedTextRef.current = nextText;
      setJsonText(nextText);
      return;
    }
    editorRef.current?.trigger("toolbar", "redo", null);
  };

  const handleFormatJson = () => {
    try {
      const parsed = JSON.parse(jsonText);
      const formatted = JSON.stringify(parsed, null, 2);
      if (formatted !== jsonText) {
        applyNewJsonText(formatted, true);
      }
    } catch {
      editorRef.current?.getAction("editor.action.formatDocument")?.run();
    }
  };

  const handleTriggerFindReplace = () => {
    editorRef.current?.focus();
    editorRef.current?.getAction("editor.action.startFindReplaceAction")?.run();
  };

  const handleTriggerFind = () => {
    editorRef.current?.focus();
    editorRef.current?.getAction("actions.find")?.run();
  };

  const jumpToLine = useCallback(
    (line: number, column = 1) => {
      if (!isFullscreen) {
        if (activeTab !== "json") {
          setActiveTab("json");
        }
        if (splitMode === "preview") {
          setSplitMode("split");
        }
      }
      setTimeout(() => {
        const editor = editorRef.current;
        if (!editor) return;
        editor.revealLineInCenter(line);
        editor.setPosition({ lineNumber: line, column });
        editor.focus();
      }, 60);
    },
    [isFullscreen, activeTab, splitMode]
  );

  const handleEditorMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    defineGeoPermitsMonacoTheme(monaco);
    monaco.editor.setTheme(monacoThemeName);

    monaco.languages.json.jsonDefaults.setDiagnosticsOptions({
      validate: true,
      allowComments: false,
      trailingCommas: "error",
    });

    editor.onDidChangeCursorPosition((e) => {
      setCursorPos({ line: e.position.lineNumber, col: e.position.column });
    });
  };

  // Ensure Monaco theme stays synchronized when monacoThemeName updates
  useEffect(() => {
    const monaco = monacoRef.current;
    if (!monaco) return;
    defineGeoPermitsMonacoTheme(monaco);
    monaco.editor.setTheme(monacoThemeName);
  }, [monacoThemeName]);

  const quickFixes = useMemo(() => generateQuickFixes(debouncedText), [debouncedText]);

  const handleDownloadJson = (targetName: string) => {
    const cleanName = targetName.trim() || fileName;
    const finalName = cleanName.toLowerCase().endsWith(".json") ? cleanName : `${cleanName}.json`;
    const blob = new Blob([jsonText], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = finalName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCommitChanges = () => {
    if (!validation.validSyntax || !validation.parsed) return;
    onCommitWorkflowJson(validation.parsed, jsonText);
  };

  const handleRevertToOriginal = () => {
    applyNewJsonText(originalJsonText, true);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(storageKey);
    }
  };

  const handleSyncTemplateHtmlToJson = (activityName: string, updatedHtml: string) => {
    if (!lastValidWorkflow) return;
    const clone = JSON.parse(JSON.stringify(lastValidWorkflow)) as WorkflowDefinition;
    const target = clone.Activities?.find((a) => a.ActivityName === activityName);
    if (!target) return;
    target.MigrationHTMLTemplate = updatedHtml;
    const nextText = JSON.stringify(clone, null, 2);
    applyNewJsonText(nextText, true);
  };

  const filteredIssues = useMemo(() => {
    return validation.issues.filter((issue) => {
      if (valSeverityFilter !== "all" && issue.severity !== valSeverityFilter) return false;
      if (valQuery.trim()) {
        const q = valQuery.toLowerCase();
        const hay =
          `${issue.title} ${issue.message} ${issue.activityName || ""} ${issue.fieldName || ""} line ${issue.line}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [validation.issues, valSeverityFilter, valQuery]);

  // Grouped Dropdown Sections
  const editorMenuSections: DropdownMenuSection[] = [
    {
      title: "Edit History",
      items: [
        {
          id: "undo",
          label: "Undo",
          icon: <Undo2 className="w-4 h-4" />,
          shortcut: "Ctrl+Z",
          onClick: handleUndo,
        },
        {
          id: "redo",
          label: "Redo",
          icon: <Redo2 className="w-4 h-4" />,
          shortcut: "Ctrl+Y",
          onClick: handleRedo,
        },
      ],
    },
    {
      title: "Code Tools",
      items: [
        {
          id: "format",
          label: "Format JSON",
          icon: <Code2 className="w-4 h-4" />,
          onClick: handleFormatJson,
        },
        {
          id: "find",
          label: "Find",
          icon: <Search className="w-4 h-4" />,
          shortcut: "Ctrl+F",
          onClick: handleTriggerFind,
        },
        {
          id: "replace",
          label: "Replace",
          icon: <Replace className="w-4 h-4" />,
          shortcut: "Ctrl+H",
          onClick: handleTriggerFindReplace,
        },
      ],
    },
    {
      title: `Quick Fixes (${quickFixes.length})`,
      items:
        quickFixes.length > 0
          ? quickFixes.map((fix) => ({
              id: `qf-${fix.id}`,
              label: fix.title,
              description: fix.description,
              icon: <Wand2 className="w-4 h-4" />,
              tone: "blue" as const,
              onClick: () => setActiveFixProposal(fix),
            }))
          : [
              {
                id: "qf-none",
                label: "No Quick Fixes Needed",
                icon: <CheckCircle2 className="w-4 h-4" />,
                disabled: true,
                onClick: () => {},
              },
            ],
    },
  ];

  const fileMenuSections: DropdownMenuSection[] = [
    {
      title: "Workspace File",
      items: [
        {
          id: "save",
          label: "Save Changes",
          description: "Apply edited JSON to active workspace",
          icon: <Save className="w-4 h-4" />,
          disabled: !hasUnsavedChanges || !validation.validSyntax,
          onClick: handleCommitChanges,
        },
        {
          id: "save-as",
          label: "Save As...",
          description: "Export under a custom filename",
          icon: <FileDown className="w-4 h-4" />,
          onClick: () => {
            setCustomFileName(fileName);
            setSaveAsOpen(true);
          },
        },
        {
          id: "export",
          label: "Export JSON",
          description: `Download ${fileName}`,
          icon: <Download className="w-4 h-4" />,
          onClick: () => handleDownloadJson(fileName),
        },
      ],
    },
    ...(differsFromOriginal
      ? [
          {
            title: "Reset",
            items: [
              {
                id: "revert",
                label: "Revert to Original",
                description: "Discard all edits since upload",
                icon: <RotateCcw className="w-4 h-4" />,
                tone: "danger" as const,
                onClick: handleRevertToOriginal,
              },
            ],
          },
        ]
      : []),
  ];

  const viewMenuSections: DropdownMenuSection[] = [
    {
      title: "Layout Mode",
      items: [
        {
          id: "view-editor",
          label: "Editor Only",
          icon: <PanelLeft className="w-4 h-4" />,
          active: activeTab === "json" && splitMode === "editor",
          onClick: () => {
            setActiveTab("json");
            setSplitMode("editor");
          },
        },
        {
          id: "view-split",
          label: "Split Screen",
          icon: <Columns2 className="w-4 h-4" />,
          active: activeTab === "json" && splitMode === "split",
          onClick: () => {
            setActiveTab("json");
            setSplitMode("split");
          },
        },
        {
          id: "view-preview",
          label: "Preview Only",
          icon: <PanelRight className="w-4 h-4" />,
          active: activeTab === "json" && splitMode === "preview",
          onClick: () => {
            setActiveTab("json");
            setSplitMode("preview");
          },
        },
        {
          id: "view-fullscreen",
          label: isFullscreen ? "Exit Full Screen" : "Full Screen",
          icon: isFullscreen ? (
            <Minimize2 className="w-4 h-4" />
          ) : (
            <Maximize2 className="w-4 h-4" />
          ),
          active: isFullscreen,
          onClick: () => setIsFullscreen((f) => !f),
        },
      ],
    },
    {
      title: "Editor Options",
      items: [
        {
          id: "opt-wrap",
          label: "Word Wrap",
          icon: <WrapText className="w-4 h-4" />,
          active: wordWrap,
          onClick: () => setWordWrap((w) => !w),
        },
        {
          id: "opt-minimap",
          label: "Code Minimap",
          icon: <MapIcon className="w-4 h-4" />,
          active: showMinimap,
          onClick: () => setShowMinimap((m) => !m),
        },
        {
          id: "opt-theme",
          label:
            effectiveEditorBase === "light"
              ? "Switch Editor to Dark"
              : "Switch Editor to Light",
          icon:
            effectiveEditorBase === "light" ? (
              <Moon className="w-4 h-4" />
            ) : (
              <Sun className="w-4 h-4" />
            ),
          onClick: () =>
            setEditorThemeOverride(effectiveEditorBase === "light" ? "dark" : "light"),
        },
      ],
    },
  ];

  const previewMenuSections: DropdownMenuSection[] = [
    {
      title: "QA Simulation",
      items: [
        {
          id: "pv-autofill",
          label: "Auto-Fill Sample Data",
          icon: <Sparkles className="w-4 h-4" />,
          onClick: () => {
            if (lastValidWorkflow) onAutoFillAll(lastValidWorkflow);
          },
        },
        {
          id: "pv-validate",
          label: "Validate JSON & Schema",
          icon: <CheckCircle2 className="w-4 h-4" />,
          onClick: () => {
            if (isFullscreen) setIsFullscreen(false);
            setActiveTab("validation");
          },
        },
        {
          id: "pv-pdfs",
          label: "Preview PDFs",
          icon: <FileText className="w-4 h-4" />,
          onClick: () => {
            if (isFullscreen) setIsFullscreen(false);
            setActiveTab("pdf");
          },
        },
        {
          id: "pv-reset",
          label: "Reset Form Values",
          icon: <RotateCcw className="w-4 h-4" />,
          tone: "danger",
          onClick: onResetValues,
        },
      ],
    },
  ];

  const renderFormPreview = () => {
    if (!lastValidWorkflow) {
      return (
        <div className="h-full min-h-0 flex flex-col bg-[#f8fafc] dark:bg-[#09090b] overflow-hidden">
          {isFullscreen && (
            <div className="h-11 shrink-0 bg-white dark:bg-[#111114] border-b border-slate-200 dark:border-zinc-800 px-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                <span className="text-[14px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
                  Live Form Preview
                </span>
              </div>
              <Button
                variant="primary"
                size="xs"
                onClick={() => setIsFullscreen(false)}
                title="Exit Full-Screen Workspace"
              >
                <Minimize2 className="w-4 h-4" />
                <span className="hidden sm:inline">Exit Full Screen</span>
              </Button>
            </div>
          )}
          <div className="flex-1 flex items-center justify-center p-6">
            <Card className="p-8 text-center space-y-2.5 max-w-md">
              <AlertCircle className="w-9 h-9 text-rose-500 mx-auto" />
              <div className="text-[17px] font-semibold text-slate-900 dark:text-zinc-100">
                Waiting for Valid GeoPermits Workflow JSON
              </div>
              <p className="text-[14px] text-slate-500 dark:text-zinc-400">
                Fix the JSON syntax error in the editor to render the live form preview.
              </p>
            </Card>
          </div>
        </div>
      );
    }

    return (
      <div className="h-full min-h-0 flex flex-col bg-[#f8fafc] dark:bg-[#09090b] overflow-hidden">
        {/* Clean Form Preview Header Strip */}
        <div className="h-11 shrink-0 bg-white dark:bg-[#111114] border-b border-slate-200 dark:border-zinc-800 px-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
            <span className="text-[14px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
              Live Form Preview
            </span>
            {!validation.validSyntax && validation.syntaxError && (
              <Badge tone="rose">
                Syntax Error Ln {validation.syntaxError.line}
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <SegmentedControl
              size="xs"
              value={formPreviewMode}
              onChange={setFormPreviewMode}
              options={[
                { value: "full", label: "Permit Form" },
                { value: "wizard", label: "Step-by-Step" },
              ]}
            />
            <DropdownMenu
              align="right"
              widthClass="w-56"
              sections={previewMenuSections}
              trigger={(open) => (
                <DropdownTriggerButton
                  label="Preview"
                  open={open}
                  variant="outline"
                />
              )}
            />
            {isFullscreen && (
              <Button
                variant="primary"
                size="xs"
                onClick={() => setIsFullscreen(false)}
                title="Exit Full-Screen Workspace"
              >
                <Minimize2 className="w-4 h-4" />
                <span className="hidden sm:inline">Exit Full Screen</span>
              </Button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-hidden">
          {formPreviewMode === "full" ? (
            <SingleScreenForm
              workflow={lastValidWorkflow}
              values={liveValues}
              applicationNumber={applicationNumber}
              embedded
              onChange={onChangeField}
              onBulkChange={(patch) => onBulkChangeFields(patch, lastValidWorkflow)}
              onAutoFillAll={() => onAutoFillAll(lastValidWorkflow)}
              onResetAll={onResetValues}
              onSubmitApplication={() => onSaveSession("Submitted", lastValidWorkflow)}
              onOpenPdfCenter={(tplName) => {
                if (isFullscreen) setIsFullscreen(false);
                if (tplName) setActiveTab("pdf");
                else onOpenPdfCenter(tplName);
              }}
            />
          ) : (
            <WorkflowSimulator
              workflow={lastValidWorkflow}
              values={liveValues}
              applicationNumber={applicationNumber}
              embedded
              currentActivityName={
                wizardActivityName || lastValidWorkflow.Activities?.[0]?.ActivityName || ""
              }
              visitedActivities={wizardVisited}
              onSetCurrentActivity={setWizardActivityName}
              onRecordVisited={(name) =>
                setWizardVisited((prev) => (prev.includes(name) ? prev : [...prev, name]))
              }
              onChange={onChangeField}
              onBulkChange={(patch) => onBulkChangeFields(patch, lastValidWorkflow)}
              onDiscard={onResetValues}
              onSaveExit={() => onSaveSession("In Progress", lastValidWorkflow)}
              onSubmitApplication={() => onSaveSession("Submitted", lastValidWorkflow)}
              onOpenPdfCenter={(tplName) => {
                if (isFullscreen) setIsFullscreen(false);
                if (tplName) setActiveTab("pdf");
                else onOpenPdfCenter(tplName);
              }}
            />
          )}
        </div>
      </div>
    );
  };

  const renderMonacoEditorPane = () => (
    <div className="h-full min-h-0 flex flex-col bg-white dark:bg-[#09090b] overflow-hidden">
      {/* Editor Tab & Status Strip */}
      <div className="h-11 shrink-0 px-3.5 border-b border-slate-200 dark:border-zinc-800 bg-slate-50/90 dark:bg-[#111114] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-mono text-[14px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
            {fileName}
          </span>
          {hasUnsavedChanges && (
            <span
              className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0"
              title="Unsaved changes"
            />
          )}
          <span
            className={`${
              isFullscreen ? "hidden xl:inline" : "hidden sm:inline"
            } text-[13px] font-mono text-slate-500 dark:text-zinc-400 shrink-0`}
          >
            {fileStats.lineCount.toLocaleString()} lines · {fileStats.sizeKb} KB
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 text-[13px] text-slate-500 dark:text-zinc-400">
          {isFullscreen && (
            <>
              <button
                type="button"
                onClick={handleUndo}
                title="Undo (Ctrl+Z)"
                aria-label="Undo"
                className="p-1.5 rounded-md text-slate-600 dark:text-zinc-400 hover:bg-slate-200/70 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-zinc-100 cursor-pointer transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                title="Redo (Ctrl+Y)"
                aria-label="Redo"
                className="p-1.5 rounded-md text-slate-600 dark:text-zinc-400 hover:bg-slate-200/70 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-zinc-100 cursor-pointer transition-colors"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleFormatJson}
                title="Format JSON"
                aria-label="Format JSON"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[13px] font-medium text-slate-600 dark:text-zinc-400 hover:bg-slate-200/70 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-zinc-100 cursor-pointer transition-colors"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Format</span>
              </button>
              <button
                type="button"
                onClick={handleTriggerFindReplace}
                title="Find & Replace (Ctrl+H)"
                aria-label="Find and Replace"
                className="p-1.5 rounded-md text-slate-600 dark:text-zinc-400 hover:bg-slate-200/70 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-zinc-100 cursor-pointer transition-colors"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
              {quickFixes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveFixProposal(quickFixes[0])}
                  title={`Quick Fix (${quickFixes.length} available)`}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] font-semibold bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 hover:bg-blue-100 dark:hover:bg-blue-500/25 cursor-pointer transition-colors"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>{quickFixes.length}</span>
                </button>
              )}
              <span className="h-4 w-px bg-slate-200 dark:bg-zinc-700 mx-0.5" />
            </>
          )}

          <span className={`${isFullscreen ? "hidden 2xl:inline" : "hidden md:inline"} font-mono`}>
            {editorFontSize}px
          </span>
          <button
            type="button"
            onClick={() => setWordWrap((w) => !w)}
            title={wordWrap ? "Disable Word Wrap" : "Enable Word Wrap"}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[13px] font-medium cursor-pointer transition-colors ${
              wordWrap
                ? "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30"
                : "text-slate-600 dark:text-zinc-400 hover:bg-slate-200/70 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-zinc-100"
            }`}
          >
            <WrapText className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Wrap</span>
          </button>

          {isFullscreen && (
            <Button
              variant={hasUnsavedChanges && validation.validSyntax ? "primary" : "outline"}
              size="xs"
              disabled={!hasUnsavedChanges || !validation.validSyntax}
              onClick={handleCommitChanges}
              title="Save live JSON changes to active workspace"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save</span>
            </Button>
          )}
        </div>
      </div>

      {/* Prominent Syntax Error Banner Inside Editor */}
      {!validation.validSyntax && validation.syntaxError && (
        <button
          type="button"
          onClick={() =>
            jumpToLine(validation.syntaxError!.line, validation.syntaxError!.column)
          }
          className="w-full shrink-0 text-left px-4 py-2.5 bg-rose-50 dark:bg-rose-950/70 border-b border-rose-300 dark:border-rose-500/40 text-[14px] text-rose-900 dark:text-rose-200 flex items-center justify-between gap-3 hover:bg-rose-100/80 dark:hover:bg-rose-900/60 cursor-pointer transition-colors"
        >
          <span className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <strong className="font-mono text-[13px] bg-rose-100 dark:bg-rose-500/20 px-1.5 py-0.5 rounded shrink-0">
              Ln {validation.syntaxError.line}:{validation.syntaxError.column}
            </strong>
            <span className="truncate font-medium">{validation.syntaxError.message}</span>
          </span>
          <span className="text-[13px] font-semibold text-rose-700 dark:text-rose-300 shrink-0">
            Jump to Error →
          </span>
        </button>
      )}

      {/* Full-Height Monaco Editor */}
      <div className="flex-1 min-h-0">
        <Editor
          height="100%"
          language="json"
          theme={monacoThemeName}
          value={jsonText}
          beforeMount={defineGeoPermitsMonacoTheme}
          onMount={handleEditorMount}
          onChange={handleEditorChange}
          options={{
            minimap: { enabled: showMinimap },
            fontSize: editorFontSize,
            lineHeight: editorLineHeight,
            lineNumbers: "on",
            folding: true,
            formatOnPaste: false,
            scrollBeyondLastLine: false,
            automaticLayout: true,
            smoothScrolling: true,
            cursorSmoothCaretAnimation: "on",
            stickyScroll: { enabled: true },
            guides: { indentation: true, bracketPairs: true },
            padding: { top: 12, bottom: 12 },
            tabSize: 2,
            wordWrap: wordWrap ? "on" : "off",
            renderValidationDecorations: "on",
            bracketPairColorization: { enabled: true },
          }}
        />
      </div>

      {/* Collapsible Problems Drawer */}
      {problemsOpen && validation.issues.length > 0 && (
        <div className="shrink-0 border-t border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#111114] flex flex-col max-h-52">
          <div className="px-3.5 py-2 border-b border-slate-200/80 dark:border-zinc-800 flex items-center justify-between text-[13px] font-semibold text-slate-700 dark:text-zinc-300">
            <span>
              Problems ({validation.summary.errors} errors, {validation.summary.warnings} warnings)
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (isFullscreen) setIsFullscreen(false);
                  setActiveTab("validation");
                }}
                className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer font-medium"
              >
                Open Full Validation Tab →
              </button>
              <button
                type="button"
                onClick={() => setProblemsOpen(false)}
                className="p-1 rounded text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
                title="Collapse Problems"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="overflow-y-auto px-2.5 py-1.5 space-y-1">
            {validation.issues.slice(0, 12).map((issue) => (
              <button
                key={issue.id}
                type="button"
                onClick={() => jumpToLine(issue.line, issue.column)}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white dark:hover:bg-zinc-800/80 text-[13px] flex items-center justify-between gap-2 cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2 min-w-0">
                  {issue.severity === "error" ? (
                    <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  ) : issue.severity === "warning" ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  ) : (
                    <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  )}
                  <span className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
                    {issue.title}
                  </span>
                  <span className="text-slate-500 dark:text-zinc-400 truncate hidden sm:inline">
                    — {issue.message}
                  </span>
                </span>
                <span className="font-mono text-[12px] text-blue-600 dark:text-blue-400 shrink-0">
                  Ln {issue.line}:{issue.column}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* VS Code-Style Bottom Status Bar */}
      <div className="h-8 shrink-0 px-3.5 border-t border-slate-200 dark:border-zinc-800 bg-slate-50/90 dark:bg-[#111114] flex items-center justify-between text-[13px] text-slate-600 dark:text-zinc-400 font-mono select-none">
        <button
          type="button"
          onClick={() => {
            if (validation.issues.length > 0) {
              setProblemsOpen((o) => !o);
            }
          }}
          className={`inline-flex items-center gap-3 transition-colors ${
            validation.issues.length > 0
              ? "hover:text-slate-900 dark:hover:text-zinc-100 cursor-pointer"
              : "cursor-default"
          }`}
          title={validation.issues.length > 0 ? "Toggle Problems panel" : "No problems"}
        >
          <span
            className={`inline-flex items-center gap-1.5 ${
              validation.summary.errors > 0
                ? "text-rose-600 dark:text-rose-400 font-semibold"
                : ""
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5" />
            {validation.summary.errors}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 ${
              validation.summary.warnings > 0
                ? "text-amber-600 dark:text-amber-400 font-semibold"
                : ""
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            {validation.summary.warnings}
          </span>
          {validation.issues.length > 0 && (
            <span className="text-slate-400 dark:text-zinc-500 inline-flex items-center">
              {problemsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </span>
          )}
        </button>

        <div className="flex items-center gap-4">
          <span>
            Ln {cursorPos.line}, Col {cursorPos.col}
          </span>
          <span className="hidden sm:inline">Spaces: 2</span>
          <span>JSON</span>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={
        isFullscreen && !onFullscreenChange
          ? "fixed inset-0 z-50 h-screen w-screen flex flex-col bg-white dark:bg-[#09090b] overflow-hidden"
          : "h-full w-full min-h-0 flex flex-col bg-white dark:bg-[#09090b] overflow-hidden"
      }
    >
      {/* Clean, Organized IDE Top Toolbar — hidden in Full Screen mode */}
      {!isFullscreen && (
        <div className="shrink-0 bg-white dark:bg-[#111114] border-b border-slate-200/90 dark:border-zinc-800 transition-colors duration-200">
        {/* Primary Action Strip */}
        <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-3">
          {/* File Identity & Live Sync / Validation Status */}
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/15 border border-blue-200/80 dark:border-blue-500/30 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Braces className="w-4 h-4" />
            </div>
            <span className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100 font-mono truncate max-w-[200px] sm:max-w-[280px]">
              {fileName}
            </span>
            {hasUnsavedChanges ? (
              <Badge tone="amber">Modified</Badge>
            ) : (
              <Badge tone="emerald">Synced</Badge>
            )}
            <button
              type="button"
              onClick={() => setActiveTab("validation")}
              className="cursor-pointer"
              title="Open Validation Results"
            >
              {!validation.validSyntax ? (
                <Badge tone="rose">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Syntax Error · Ln {validation.syntaxError?.line || 1}
                </Badge>
              ) : validation.summary.errors > 0 ? (
                <Badge tone="rose">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {validation.summary.errors} Error(s)
                </Badge>
              ) : validation.summary.warnings > 0 ? (
                <Badge tone="amber">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {validation.summary.warnings} Warning(s)
                </Badge>
              ) : (
                <Badge tone="emerald">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Valid Schema
                </Badge>
              )}
            </button>
          </div>

          {/* Grouped Action Menus + Primary Action */}
          <div className="flex flex-wrap items-center gap-2">
            <DropdownMenu
              align="right"
              widthClass="w-64"
              sections={editorMenuSections}
              trigger={(open) => (
                <DropdownTriggerButton
                  label="Editor"
                  icon={<Code2 className="w-4 h-4" />}
                  badge={quickFixes.length > 0 ? quickFixes.length : undefined}
                  open={open}
                  variant="outline"
                />
              )}
            />

            <DropdownMenu
              align="right"
              widthClass="w-64"
              sections={fileMenuSections}
              trigger={(open) => (
                <DropdownTriggerButton
                  label="File"
                  icon={<FolderCog className="w-4 h-4" />}
                  open={open}
                  variant="outline"
                />
              )}
            />

            <DropdownMenu
              align="right"
              widthClass="w-60"
              sections={viewMenuSections}
              trigger={(open) => (
                <DropdownTriggerButton
                  label="View"
                  icon={<Columns2 className="w-4 h-4" />}
                  open={open}
                  variant="outline"
                />
              )}
            />

            <DropdownMenu
              align="right"
              widthClass="w-56"
              sections={previewMenuSections}
              trigger={(open) => (
                <DropdownTriggerButton
                  label="More Actions"
                  icon={<MoreHorizontal className="w-4 h-4" />}
                  open={open}
                  variant="secondary"
                />
              )}
            />

            <Button
              variant={hasUnsavedChanges && validation.validSyntax ? "primary" : "outline"}
              size="xs"
              disabled={!hasUnsavedChanges || !validation.validSyntax}
              onClick={handleCommitChanges}
              title="Save live JSON changes to active workspace"
            >
              <Save className="w-4 h-4" />
              <span>Save</span>
            </Button>
          </div>
        </div>

        {/* Clean Sub-Bar: Mode Tabs + Quick Split / Fullscreen Switch */}
        <div className="px-4 py-2 border-t border-slate-100 dark:border-zinc-800/80 bg-slate-50/70 dark:bg-[#0c0c0f] flex flex-wrap items-center justify-between gap-2.5">
          <SegmentedControl
            size="xs"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              {
                value: "json",
                label: (
                  <>
                    <Code2 className="w-4 h-4" /> JSON Editor
                  </>
                ),
              },
              {
                value: "form",
                label: (
                  <>
                    <Eye className="w-4 h-4" /> Form Preview
                  </>
                ),
              },
              {
                value: "pdf",
                label: (
                  <>
                    <FileText className="w-4 h-4" /> PDF Preview
                  </>
                ),
              },
              {
                value: "validation",
                label: (
                  <>
                    <AlertTriangle className="w-4 h-4" /> Validation ({validation.issues.length})
                  </>
                ),
              },
            ]}
          />

          <div className="flex flex-wrap items-center gap-2">
            {activeTab === "json" && (
              <SegmentedControl
                size="xs"
                value={splitMode}
                onChange={setSplitMode}
                options={[
                  {
                    value: "editor",
                    label: (
                      <>
                        <PanelLeft className="w-3.5 h-3.5" /> Editor
                      </>
                    ),
                  },
                  {
                    value: "split",
                    label: (
                      <>
                        <Columns2 className="w-3.5 h-3.5" /> Split
                      </>
                    ),
                  },
                  {
                    value: "preview",
                    label: (
                      <>
                        <PanelRight className="w-3.5 h-3.5" /> Preview
                      </>
                    ),
                  },
                ]}
              />
            )}

            <Button
              variant={isFullscreen ? "primary" : "outline"}
              size="xs"
              onClick={() => setIsFullscreen((f) => !f)}
              title={isFullscreen ? "Exit Full-Screen Workspace" : "Full-Screen Workspace"}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Exit Full Screen</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Full Screen</span>
                </>
              )}
            </Button>
          </div>
        </div>
        </div>
      )}

      {/* Main Content Area by Active Tab — Full Available Height */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {isFullscreen ? (
          <ResizableSplitPane
            storageKey="geopermits-qa-editor-split"
            defaultRatio={52}
            minRatio={25}
            maxRatio={75}
            onResizeEnd={() => editorRef.current?.layout()}
            left={renderMonacoEditorPane()}
            right={renderFormPreview()}
          />
        ) : (
          <>
            {activeTab === "json" && (
          <>
            {splitMode === "editor" && (
              <div className="flex-1 min-h-0 flex flex-col">{renderMonacoEditorPane()}</div>
            )}

            {splitMode === "preview" && (
              <div className="flex-1 min-h-0 flex flex-col">{renderFormPreview()}</div>
            )}

            {splitMode === "split" && (
              <ResizableSplitPane
                storageKey="geopermits-qa-editor-split"
                defaultRatio={52}
                minRatio={25}
                maxRatio={75}
                onResizeEnd={() => editorRef.current?.layout()}
                left={renderMonacoEditorPane()}
                right={renderFormPreview()}
              />
            )}
          </>
        )}

        {activeTab === "form" && (
          <div className="flex-1 min-h-0 flex flex-col">{renderFormPreview()}</div>
        )}

        {activeTab === "pdf" &&
          (lastValidWorkflow ? (
            <div className="flex-1 min-h-0 flex flex-col">
              <LivePdfHtmlEditor
                workflow={lastValidWorkflow}
                values={liveValues}
                editorTheme={monacoThemeName}
                editorFontSize={editorFontSize}
                onSyncTemplateToJson={handleSyncTemplateHtmlToJson}
              />
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center p-6 bg-[#f8fafc] dark:bg-[#09090b]">
              <Card className="p-8 text-center space-y-2.5 max-w-md">
                <AlertCircle className="w-9 h-9 text-rose-500 mx-auto" />
                <div className="text-[17px] font-semibold text-slate-900 dark:text-zinc-100">
                  Waiting for Valid GeoPermits Workflow JSON
                </div>
                <p className="text-[14px] text-slate-500 dark:text-zinc-400">
                  Fix the JSON syntax error in the editor to preview PDF templates.
                </p>
              </Card>
            </div>
          ))}

        {activeTab === "validation" && (
          <div className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 bg-[#f8fafc] dark:bg-[#09090b] space-y-4">
            {/* Validation Summary & Filter Bar */}
            <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={valQuery}
                    onChange={(e) => setValQuery(e.target.value)}
                    placeholder="Filter errors, fields, line numbers..."
                    className={`pl-9 pr-3 py-1.5 rounded-lg text-[14px] w-64 h-9 ${INPUT_FIELD_CLASS}`}
                  />
                </div>

                <SegmentedControl
                  size="xs"
                  value={valSeverityFilter}
                  onChange={setValSeverityFilter}
                  options={[
                    { value: "all", label: `All (${validation.issues.length})` },
                    { value: "error", label: `Errors (${validation.summary.errors})` },
                    { value: "warning", label: `Warnings (${validation.summary.warnings})` },
                    { value: "info", label: `Info (${validation.summary.info})` },
                  ]}
                />
              </div>

              {quickFixes.length > 0 && (
                <Button
                  variant="subtle-blue"
                  size="sm"
                  onClick={() => setActiveFixProposal(quickFixes[0])}
                >
                  <Sparkles className="w-4 h-4" /> Preview Quick Fix ({quickFixes[0].title})
                </Button>
              )}
            </Card>

            <Card className="divide-y divide-slate-100 dark:divide-zinc-800 overflow-hidden">
              {filteredIssues.length === 0 ? (
                <div className="p-12 text-center space-y-2.5">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                  <div className="text-[18px] font-semibold text-slate-900 dark:text-zinc-100">
                    No Issues Found
                  </div>
                  <p className="text-[14px] text-slate-500 dark:text-zinc-400">
                    {validation.issues.length === 0
                      ? "Your GeoPermits JSON passed all syntax and configuration checks."
                      : "Adjust your search or severity filters to inspect other items."}
                  </p>
                </div>
              ) : (
                filteredIssues.map((issue: LocatedIssue) => (
                  <button
                    key={issue.id}
                    type="button"
                    onClick={() => jumpToLine(issue.line, issue.column)}
                    className={`w-full text-left p-4 transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-3 cursor-pointer ${
                      issue.severity === "error"
                        ? "bg-rose-50/40 dark:bg-rose-500/5 hover:bg-rose-50/80 dark:hover:bg-rose-500/10"
                        : issue.severity === "warning"
                        ? "bg-amber-50/30 dark:bg-amber-500/5 hover:bg-amber-50/70 dark:hover:bg-amber-500/10"
                        : "hover:bg-blue-50/40 dark:hover:bg-zinc-800/60"
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {issue.severity === "error" ? (
                        <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      ) : issue.severity === "warning" ? (
                        <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      ) : (
                        <Info className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                      )}
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
                            {issue.title}
                          </span>
                          <Badge
                            tone={
                              issue.severity === "error"
                                ? "rose"
                                : issue.severity === "warning"
                                ? "amber"
                                : "blue"
                            }
                          >
                            {issue.severity.toUpperCase()}
                          </Badge>
                          {issue.activityName && <Badge tone="blue">{issue.activityName}</Badge>}
                          {issue.fieldName && (
                            <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-mono text-[12px]">
                              {issue.fieldName}
                            </span>
                          )}
                        </div>
                        <p className="text-[14px] text-slate-600 dark:text-zinc-300 leading-relaxed">
                          {issue.message}
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-800 hover:bg-blue-100 dark:hover:bg-blue-500/20 text-blue-700 dark:text-blue-300 font-mono text-[13px] font-medium">
                      Ln {issue.line}:{issue.column} →
                    </span>
                  </button>
                ))
              )}
            </Card>
          </div>
        )}
          </>
        )}
      </div>

      {/* Quick Fix Diff Preview Modal */}
      <QuickFixModal
        proposal={activeFixProposal}
        onClose={() => setActiveFixProposal(null)}
        onApply={(fix) => applyNewJsonText(fix.afterText, true)}
      />

      {/* Save As Custom Filename Modal */}
      {saveAsOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 dark:bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111114] rounded-2xl shadow-2xl border border-slate-200 dark:border-zinc-800 max-w-md w-full p-6 space-y-4 animate-field-in">
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-semibold text-slate-900 dark:text-zinc-100">
                Export / Save JSON As
              </h3>
              <button
                type="button"
                onClick={() => setSaveAsOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2">
              <label className="block text-[15px] font-medium text-slate-800 dark:text-zinc-200">
                Filename
              </label>
              <input
                type="text"
                value={customFileName}
                onChange={(e) => setCustomFileName(e.target.value)}
                placeholder="workflow_fixed.json"
                className={`w-full rounded-lg px-3.5 py-2.5 text-[15px] font-mono ${INPUT_FIELD_CLASS}`}
              />
              <p className="text-[13px] text-slate-500 dark:text-zinc-400">
                Downloads your current working JSON with this filename without overwriting the
                original file.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <Button variant="outline" size="sm" onClick={() => setSaveAsOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  handleDownloadJson(customFileName);
                  setSaveAsOpen(false);
                }}
              >
                <Download className="w-4 h-4" /> Download JSON
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
