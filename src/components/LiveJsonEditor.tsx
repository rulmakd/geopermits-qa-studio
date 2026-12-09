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
  FileText,
  Info,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Moon,
  PanelLeft,
  PanelRight,
  Redo2,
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
  onChangeField,
  onBulkChangeFields,
  onAutoFillAll,
  onResetValues,
  onCommitWorkflowJson,
  onOpenPdfCenter,
  onSaveSession,
}: LiveJsonEditorProps) {
  const { resolvedTheme } = useTheme();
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
  const [editorThemeOverride, setEditorThemeOverride] = useState<"vs" | "vs-dark" | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [wordWrap, setWordWrap] = useState<boolean>(false);
  const [showMinimap, setShowMinimap] = useState<boolean>(true);
  const [problemsOpen, setProblemsOpen] = useState<boolean>(false);
  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({ line: 1, col: 1 });

  // Reset per-editor override whenever global theme changes so Monaco stays in sync
  useEffect(() => {
    setEditorThemeOverride(null);
  }, [resolvedTheme]);

  const effectiveEditorBaseTheme: "vs" | "vs-dark" =
    editorThemeOverride ?? (resolvedTheme === "dark" ? "vs-dark" : "vs");
  const monacoThemeName =
    effectiveEditorBaseTheme === "vs-dark" ? "geopermits-dark" : "vs";

  // Undo / Redo stack for programmatic edits & quick fixes
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const lastTrackedTextRef = useRef<string>(jsonText);

  // Quick Fix state
  const [quickFixMenuOpen, setQuickFixMenuOpen] = useState(false);
  const [activeFixProposal, setActiveFixProposal] = useState<QuickFixProposal | null>(null);
  const quickFixRef = useRef<HTMLDivElement | null>(null);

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

  // Close Quick Fix menu on outside click
  useEffect(() => {
    if (!quickFixMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (quickFixRef.current && !quickFixRef.current.contains(e.target as Node)) {
        setQuickFixMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", handleOutside);
    return () => window.removeEventListener("mousedown", handleOutside);
  }, [quickFixMenuOpen]);

  // Re-layout Monaco when layout dimensions change
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      editorRef.current?.layout();
    });
    return () => cancelAnimationFrame(raf);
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
      if (activeTab !== "json") {
        setActiveTab("json");
      }
      if (splitMode === "preview") {
        setSplitMode("split");
      }
      setTimeout(() => {
        const editor = editorRef.current;
        if (!editor) return;
        editor.revealLineInCenter(line);
        editor.setPosition({ lineNumber: line, column });
        editor.focus();
      }, 60);
    },
    [activeTab, splitMode]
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

  const renderFormPreview = () => {
    if (!lastValidWorkflow) {
      return (
        <div className="h-full flex items-center justify-center p-6 bg-[#f8fafc] dark:bg-[#0A0A0A]">
          <Card className="p-8 text-center space-y-2 max-w-md">
            <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
            <div className="text-sm font-semibold text-slate-900 dark:text-[#FAFAFA]">
              Waiting for Valid GeoPermits Workflow JSON
            </div>
            <p className="text-xs text-slate-500 dark:text-[#A3A3A3]">
              Fix the JSON syntax error in the editor to render the live form preview.
            </p>
          </Card>
        </div>
      );
    }

    return (
      <div className="h-full min-h-0 flex flex-col bg-[#f8fafc] dark:bg-[#0A0A0A] overflow-hidden">
        {/* Compact Form Preview Header Strip */}
        <div className="h-8 shrink-0 bg-white dark:bg-[#161616] border-b border-slate-200 dark:border-[#2A2A2A] px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span className="text-[11px] font-semibold text-slate-800 dark:text-[#FAFAFA] truncate">
              Live Form Preview
            </span>
            {!validation.validSyntax && validation.syntaxError && (
              <Badge tone="rose">
                Syntax Error Ln {validation.syntaxError.line} (last valid)
              </Badge>
            )}
          </div>
          <SegmentedControl
            size="xs"
            value={formPreviewMode}
            onChange={setFormPreviewMode}
            options={[
              { value: "full", label: "Full Form" },
              { value: "wizard", label: "Step-by-Step" },
            ]}
          />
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
    <div className="h-full min-h-0 flex flex-col bg-white dark:bg-[#0A0A0A] overflow-hidden">
      {/* Slim VS Code Editor Tab & Controls Bar */}
      <div className="h-8 shrink-0 px-3 border-b border-slate-200 dark:border-[#2A2A2A] bg-slate-50/90 dark:bg-[#161616] flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-[11px] font-semibold text-slate-800 dark:text-[#FAFAFA] truncate">
            {fileName}
          </span>
          {hasUnsavedChanges && (
            <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" title="Unsaved changes" />
          )}
          <span className="hidden sm:inline text-[10px] font-mono text-slate-400 dark:text-[#8A8A8A]">
            {fileStats.lineCount.toLocaleString()} lines · {fileStats.sizeKb} KB
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setWordWrap((w) => !w)}
            title={wordWrap ? "Disable Word Wrap" : "Enable Word Wrap"}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer transition-colors ${
              wordWrap
                ? "bg-blue-50 dark:bg-white/15 text-blue-700 dark:text-white border border-blue-200 dark:border-white/20"
                : "text-slate-500 dark:text-[#A3A3A3] hover:bg-slate-200/70 dark:hover:bg-[#1C1C1C] hover:text-slate-800 dark:hover:text-[#FAFAFA]"
            }`}
          >
            <WrapText className="w-3 h-3" />
            <span className="hidden md:inline">Wrap</span>
          </button>

          <button
            type="button"
            onClick={() => setShowMinimap((m) => !m)}
            title={showMinimap ? "Hide Minimap" : "Show Minimap"}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer transition-colors ${
              showMinimap
                ? "bg-blue-50 dark:bg-white/15 text-blue-700 dark:text-white border border-blue-200 dark:border-white/20"
                : "text-slate-500 dark:text-[#A3A3A3] hover:bg-slate-200/70 dark:hover:bg-[#1C1C1C] hover:text-slate-800 dark:hover:text-[#FAFAFA]"
            }`}
          >
            <MapIcon className="w-3 h-3" />
            <span className="hidden md:inline">Map</span>
          </button>
        </div>
      </div>

      {/* Syntax Error Banner Inside Editor */}
      {!validation.validSyntax && validation.syntaxError && (
        <button
          type="button"
          onClick={() =>
            jumpToLine(validation.syntaxError!.line, validation.syntaxError!.column)
          }
          className="w-full shrink-0 text-left px-3 py-1.5 bg-rose-50 dark:bg-rose-950/60 border-b border-rose-200 dark:border-rose-500/30 text-xs text-rose-800 dark:text-rose-300 flex items-center justify-between gap-2 hover:bg-rose-100/70 dark:hover:bg-rose-900/50 cursor-pointer transition-colors"
        >
          <span className="flex items-center gap-1.5 truncate">
            <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
            <strong className="font-mono text-[11px]">
              Ln {validation.syntaxError.line}:{validation.syntaxError.column}
            </strong>
            <span className="truncate text-[11px]">{validation.syntaxError.message}</span>
          </span>
          <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-400 shrink-0">
            Jump →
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
            fontSize: 13,
            lineHeight: 20,
            lineNumbers: "on",
            folding: true,
            formatOnPaste: false,
            scrollBeyondLastLine: false,
            automaticLayout: true,
            smoothScrolling: true,
            cursorSmoothCaretAnimation: "on",
            stickyScroll: { enabled: true },
            guides: { indentation: true, bracketPairs: true },
            padding: { top: 8, bottom: 8 },
            tabSize: 2,
            wordWrap: wordWrap ? "on" : "off",
            renderValidationDecorations: "on",
            bracketPairColorization: { enabled: true },
          }}
        />
      </div>

      {/* Collapsible Problems Drawer */}
      {problemsOpen && validation.issues.length > 0 && (
        <div className="shrink-0 border-t border-slate-200 dark:border-[#2A2A2A] bg-slate-50 dark:bg-[#161616] flex flex-col max-h-40">
          <div className="px-3 py-1.5 border-b border-slate-200/80 dark:border-[#2A2A2A] flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-[#A3A3A3]">
            <span>
              Problems ({validation.summary.errors} errors, {validation.summary.warnings} warnings)
            </span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveTab("validation")}
                className="text-blue-600 dark:text-white hover:underline cursor-pointer font-medium"
              >
                Open Full Validation Tab →
              </button>
              <button
                type="button"
                onClick={() => setProblemsOpen(false)}
                className="p-0.5 rounded text-slate-400 dark:text-[#8A8A8A] hover:text-slate-700 dark:hover:text-[#FAFAFA] cursor-pointer"
                title="Collapse Problems"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="overflow-y-auto px-2 py-1 space-y-0.5">
            {validation.issues.slice(0, 12).map((issue) => (
              <button
                key={issue.id}
                type="button"
                onClick={() => jumpToLine(issue.line, issue.column)}
                className="w-full text-left px-2 py-1 rounded hover:bg-white dark:hover:bg-[#1C1C1C] text-[11px] flex items-center justify-between gap-2 cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  {issue.severity === "error" ? (
                    <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                  ) : issue.severity === "warning" ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  ) : (
                    <Info className="w-3.5 h-3.5 text-blue-600 dark:text-white shrink-0" />
                  )}
                  <span className="font-medium text-slate-800 dark:text-[#FAFAFA] truncate">
                    {issue.title}
                  </span>
                  <span className="text-slate-500 dark:text-[#A3A3A3] truncate hidden sm:inline">
                    — {issue.message}
                  </span>
                </span>
                <span className="font-mono text-[10px] text-blue-600 dark:text-white shrink-0">
                  Ln {issue.line}:{issue.column}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* VS Code-Style Bottom Status Bar */}
      <div className="h-6 shrink-0 px-3 border-t border-slate-200 dark:border-[#2A2A2A] bg-slate-50/90 dark:bg-[#161616] flex items-center justify-between text-[11px] text-slate-500 dark:text-[#8A8A8A] font-mono select-none">
        <button
          type="button"
          onClick={() => {
            if (validation.issues.length > 0) {
              setProblemsOpen((o) => !o);
            }
          }}
          className={`inline-flex items-center gap-2 transition-colors ${
            validation.issues.length > 0
              ? "hover:text-slate-900 dark:hover:text-[#FAFAFA] cursor-pointer"
              : "cursor-default"
          }`}
          title={validation.issues.length > 0 ? "Toggle Problems panel" : "No problems"}
        >
          <span className="inline-flex items-center gap-1">
            <AlertCircle
              className={`w-3 h-3 ${
                validation.summary.errors > 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-slate-400 dark:text-[#737373]"
              }`}
            />
            {validation.summary.errors}
          </span>
          <span className="inline-flex items-center gap-1">
            <AlertTriangle
              className={`w-3 h-3 ${
                validation.summary.warnings > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-slate-400 dark:text-[#737373]"
              }`}
            />
            {validation.summary.warnings}
          </span>
          {validation.issues.length > 0 && (
            <span className="text-slate-400 dark:text-[#737373] inline-flex items-center">
              {problemsOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            </span>
          )}
        </button>

        <div className="flex items-center gap-3">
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
        isFullscreen
          ? "fixed inset-0 z-50 h-screen w-screen flex flex-col bg-white dark:bg-[#0A0A0A] overflow-hidden"
          : "h-full w-full min-h-0 flex flex-col bg-white dark:bg-[#0A0A0A] overflow-hidden"
      }
    >
      {/* Compact VS Code / Linear IDE Top Toolbar */}
      <div className="shrink-0 bg-white dark:bg-[#161616] border-b border-slate-200/90 dark:border-[#2A2A2A] transition-colors duration-200">
        {/* Primary Action Strip */}
        <div className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
          {/* File Identity & Live Status */}
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <div className="w-6 h-6 rounded-md bg-blue-50 dark:bg-white/10 border border-blue-200/80 dark:border-white/20 text-blue-600 dark:text-white flex items-center justify-center shrink-0">
              <Braces className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-semibold text-slate-900 dark:text-[#FAFAFA] font-mono truncate max-w-[180px] sm:max-w-[240px]">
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
                  Syntax Error · Ln {validation.syntaxError?.line || 1}
                </Badge>
              ) : validation.summary.errors > 0 ? (
                <Badge tone="rose">{validation.summary.errors} Error(s)</Badge>
              ) : validation.summary.warnings > 0 ? (
                <Badge tone="amber">{validation.summary.warnings} Warning(s)</Badge>
              ) : (
                <Badge tone="emerald">Valid Schema</Badge>
              )}
            </button>
          </div>

          {/* Compact Editor Actions */}
          <div className="flex flex-wrap items-center gap-1">
            <Button variant="ghost" size="xs" onClick={handleUndo} title="Undo">
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Undo</span>
            </Button>
            <Button variant="ghost" size="xs" onClick={handleRedo} title="Redo">
              <Redo2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Redo</span>
            </Button>
            <Button variant="outline" size="xs" onClick={handleFormatJson} title="Format JSON">
              <Code2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Format</span>
            </Button>
            <Button variant="outline" size="xs" onClick={handleTriggerFind} title="Find (Ctrl+F)">
              <Search className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Find</span>
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={handleTriggerFindReplace}
              title="Find & Replace (Ctrl+H)"
            >
              <span className="hidden md:inline">Replace</span>
              <span className="md:hidden">H</span>
            </Button>

            {/* Quick Fix Dropdown */}
            <div className="relative" ref={quickFixRef}>
              <Button
                variant={quickFixes.length > 0 ? "subtle-blue" : "outline"}
                size="xs"
                onClick={() => setQuickFixMenuOpen((v) => !v)}
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Quick Fix</span>
                {quickFixes.length > 0 && (
                  <span className="px-1.5 py-0 rounded-full bg-blue-600 dark:bg-white text-white dark:text-black text-[10px] font-bold">
                    {quickFixes.length}
                  </span>
                )}
              </Button>

              {quickFixMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-80 bg-white dark:bg-[#161616] border border-slate-200 dark:border-[#2A2A2A] rounded-xl shadow-xl z-40 p-2 space-y-1 animate-field-in">
                  <div className="px-2.5 py-1.5 border-b border-slate-100 dark:border-[#2A2A2A] flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A3A3A3]">
                      Safe Quick Fix Proposals
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuickFixMenuOpen(false)}
                      className="text-slate-400 dark:text-[#8A8A8A] hover:text-slate-700 dark:hover:text-[#FAFAFA] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {quickFixes.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500 dark:text-[#A3A3A3]">
                      No automatic fixes needed right now.
                    </div>
                  ) : (
                    quickFixes.map((fix) => (
                      <button
                        key={fix.id}
                        type="button"
                        onClick={() => {
                          setQuickFixMenuOpen(false);
                          setActiveFixProposal(fix);
                        }}
                        className="w-full text-left p-2.5 rounded-lg hover:bg-blue-50/70 dark:hover:bg-[#1C1C1C] transition-colors cursor-pointer space-y-0.5"
                      >
                        <div className="text-xs font-semibold text-slate-900 dark:text-[#FAFAFA] flex items-center justify-between gap-2">
                          <span>{fix.title}</span>
                          <span className="text-[10px] font-medium text-blue-600 dark:text-white">
                            Preview Diff
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-[#A3A3A3] leading-snug">
                          {fix.description}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <span className="hidden sm:inline-block h-4 w-px bg-slate-200 dark:bg-[#2A2A2A] mx-0.5" />

            {differsFromOriginal && (
              <Button
                variant="ghost"
                size="xs"
                onClick={handleRevertToOriginal}
                title="Discard edits and revert to original uploaded JSON"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Revert</span>
              </Button>
            )}

            <Button
              variant="outline"
              size="xs"
              disabled={!hasUnsavedChanges || !validation.validSyntax}
              onClick={handleCommitChanges}
              title="Apply edited JSON to active workspace file"
            >
              <Save className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Save</span>
            </Button>

            <Button
              variant="outline"
              size="xs"
              onClick={() => {
                setCustomFileName(fileName);
                setSaveAsOpen(true);
              }}
              title="Save As..."
            >
              <span className="hidden lg:inline">Save As...</span>
              <span className="lg:hidden">As...</span>
            </Button>

            <Button
              variant="primary"
              size="xs"
              onClick={() => handleDownloadJson(fileName)}
              title="Export JSON"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export</span>
            </Button>
          </div>
        </div>

        {/* Sub-Bar: Mode Tabs + Split Switcher + Editor Theme Override + Fullscreen */}
        <div className="px-3 py-1.5 border-t border-slate-100 dark:border-[#2A2A2A] bg-slate-50/60 dark:bg-[#0A0A0A]/60 flex flex-wrap items-center justify-between gap-2">
          <SegmentedControl
            size="xs"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              {
                value: "json",
                label: (
                  <>
                    <Code2 className="w-3.5 h-3.5" /> JSON Editor
                  </>
                ),
              },
              {
                value: "form",
                label: (
                  <>
                    <Eye className="w-3.5 h-3.5" /> Form Preview
                  </>
                ),
              },
              {
                value: "pdf",
                label: (
                  <>
                    <FileText className="w-3.5 h-3.5" /> PDF Preview
                  </>
                ),
              },
              {
                value: "validation",
                label: (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5" /> Validation ({validation.issues.length})
                  </>
                ),
              },
            ]}
          />

          <div className="flex flex-wrap items-center gap-1.5">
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
                        <PanelLeft className="w-3 h-3" /> Editor Only
                      </>
                    ),
                  },
                  {
                    value: "split",
                    label: (
                      <>
                        <Columns2 className="w-3 h-3" /> Split Screen
                      </>
                    ),
                  },
                  {
                    value: "preview",
                    label: (
                      <>
                        <PanelRight className="w-3 h-3" /> Preview Only
                      </>
                    ),
                  },
                ]}
              />
            )}

            <button
              type="button"
              onClick={() =>
                setEditorThemeOverride(effectiveEditorBaseTheme === "vs" ? "vs-dark" : "vs")
              }
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A2A2A] bg-white dark:bg-[#161616] hover:bg-slate-50 dark:hover:bg-[#1C1C1C] text-[11px] font-medium text-slate-600 dark:text-[#A3A3A3] hover:text-slate-900 dark:hover:text-[#FAFAFA] cursor-pointer h-7 transition-colors"
              title="Toggle Monaco Editor Light/Dark theme"
            >
              {effectiveEditorBaseTheme === "vs" ? (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Dark Editor</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Light Editor</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsFullscreen((f) => !f)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer h-7 transition-colors ${
                isFullscreen
                  ? "bg-blue-600 dark:bg-white border-blue-600 dark:border-white text-white dark:text-black hover:bg-blue-700 dark:hover:bg-neutral-200"
                  : "bg-white dark:bg-[#161616] border-slate-200 dark:border-[#2A2A2A] text-slate-600 dark:text-[#A3A3A3] hover:bg-slate-50 dark:hover:bg-[#1C1C1C] hover:text-slate-900 dark:hover:text-[#FAFAFA]"
              }`}
              title={isFullscreen ? "Exit Full-Screen Workspace" : "Full-Screen Workspace"}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Exit Full Screen</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Full Screen</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area by Active Tab — Full Available Height */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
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
                onSyncTemplateToJson={handleSyncTemplateHtmlToJson}
              />
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center p-6 bg-[#f8fafc] dark:bg-[#0A0A0A]">
              <Card className="p-8 text-center space-y-2 max-w-md">
                <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
                <div className="text-sm font-semibold text-slate-900 dark:text-[#FAFAFA]">
                  Waiting for Valid GeoPermits Workflow JSON
                </div>
                <p className="text-xs text-slate-500 dark:text-[#A3A3A3]">
                  Fix the JSON syntax error in the editor to preview PDF templates.
                </p>
              </Card>
            </div>
          ))}

        {activeTab === "validation" && (
          <div className="flex-1 min-h-0 overflow-y-auto p-3 md:p-4 bg-[#f8fafc] dark:bg-[#0A0A0A] space-y-3">
            {/* Validation Summary & Filter Bar */}
            <Card className="p-3.5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#737373] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={valQuery}
                    onChange={(e) => setValQuery(e.target.value)}
                    placeholder="Filter errors, fields, line numbers..."
                    className={`pl-8 pr-3 py-1 rounded-lg text-xs w-60 h-7 ${INPUT_FIELD_CLASS}`}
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
                  size="xs"
                  onClick={() => setActiveFixProposal(quickFixes[0])}
                >
                  <Sparkles className="w-3.5 h-3.5" /> Preview Quick Fix ({quickFixes[0].title})
                </Button>
              )}
            </Card>

            <Card className="divide-y divide-slate-100 dark:divide-[#2A2A2A] overflow-hidden">
              {filteredIssues.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />
                  <div className="text-sm font-semibold text-slate-900 dark:text-[#FAFAFA]">
                    No Issues Found
                  </div>
                  <p className="text-xs text-slate-500 dark:text-[#A3A3A3]">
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
                    className="w-full text-left p-3.5 hover:bg-blue-50/40 dark:hover:bg-[#1C1C1C]/70 transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 cursor-pointer"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {issue.severity === "error" ? (
                        <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      ) : issue.severity === "warning" ? (
                        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      ) : (
                        <Info className="w-4 h-4 text-blue-600 dark:text-white shrink-0 mt-0.5" />
                      )}
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-900 dark:text-[#FAFAFA]">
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
                            <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-white/10 text-indigo-700 dark:text-neutral-200 font-mono text-[10px]">
                              {issue.fieldName}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-[#A3A3A3]">{issue.message}</p>
                      </div>
                    </div>

                    <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-[#1C1C1C] hover:bg-blue-100 dark:hover:bg-white/15 text-blue-700 dark:text-white font-mono text-[11px] font-medium">
                      Ln {issue.line}:{issue.column} →
                    </span>
                  </button>
                ))
              )}
            </Card>
          </div>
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
        <div className="fixed inset-0 z-50 bg-slate-900/40 dark:bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#161616] rounded-2xl shadow-2xl border border-slate-200 dark:border-[#2A2A2A] max-w-md w-full p-5 space-y-4 animate-field-in">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#FAFAFA]">
                Export / Save JSON As
              </h3>
              <button
                type="button"
                onClick={() => setSaveAsOpen(false)}
                className="p-1 rounded-lg text-slate-400 dark:text-[#8A8A8A] hover:text-slate-700 dark:hover:text-[#FAFAFA] hover:bg-slate-100 dark:hover:bg-[#1C1C1C] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-[#FAFAFA]">
                Filename
              </label>
              <input
                type="text"
                value={customFileName}
                onChange={(e) => setCustomFileName(e.target.value)}
                placeholder="workflow_fixed.json"
                className={`w-full rounded-lg px-3 py-2 text-xs font-mono ${INPUT_FIELD_CLASS}`}
              />
              <p className="text-[11px] text-slate-500 dark:text-[#A3A3A3]">
                Downloads your current working JSON with this filename without overwriting the
                original file.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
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
                <Download className="w-3.5 h-3.5" /> Download JSON
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
