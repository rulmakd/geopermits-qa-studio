"use client";

import React from "react";
import {
  Check,
  Code2,
  LayoutGrid,
  Monitor,
  Moon,
  PanelLeft,
  PanelLeftClose,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Type,
  X,
} from "lucide-react";
import {
  EditorThemePreference,
  SidebarDefaultState,
  ThemeMode,
  UiDensity,
  useTheme,
} from "./ThemeProvider";
import { Badge, Button, Card } from "./ui/Primitives";
import { GeoPermitsLogo } from "./GeoPermitsLogo";

export const APP_VERSION = "1.0.0";

export function SettingsPanel({
  onApplySidebarState,
}: {
  onApplySidebarState?: (collapsed: boolean) => void;
}) {
  const { theme, setTheme, preferences, updatePreferences, resetPreferences } = useTheme();

  const themeOptions: {
    value: ThemeMode;
    label: string;
    desc: string;
    icon: React.ReactNode;
    previewBg: string;
    previewBar: string;
  }[] = [
    {
      value: "light",
      label: "Light",
      desc: "Crisp daylight workspace",
      icon: <Sun className="w-4 h-4" />,
      previewBg: "bg-slate-50 border-slate-200",
      previewBar: "bg-white border-slate-200",
    },
    {
      value: "dark",
      label: "Dark",
      desc: "Low-glare developer IDE",
      icon: <Moon className="w-4 h-4" />,
      previewBg: "bg-zinc-950 border-zinc-800",
      previewBar: "bg-zinc-900 border-zinc-800",
    },
    {
      value: "system",
      label: "System",
      desc: "Match OS appearance",
      icon: <Monitor className="w-4 h-4" />,
      previewBg: "bg-gradient-to-br from-slate-100 via-slate-200 to-zinc-900 border-slate-300",
      previewBar: "bg-blue-600 border-blue-500",
    },
  ];

  const editorThemeOptions: { value: EditorThemePreference; label: string; desc: string }[] = [
    { value: "system", label: "Match App", desc: "Follow active Light/Dark theme" },
    { value: "light", label: "VS Light", desc: "Always light syntax canvas" },
    { value: "dark", label: "GeoPermits Dark", desc: "Always dark syntax canvas" },
  ];

  const fontSizes = [13, 14, 15, 16, 17, 18];

  const sidebarOptions: {
    value: SidebarDefaultState;
    label: string;
    desc: string;
    icon: React.ReactNode;
  }[] = [
    {
      value: "expanded",
      label: "Expanded",
      desc: "Show icons and full navigation labels",
      icon: <PanelLeft className="w-4 h-4" />,
    },
    {
      value: "collapsed",
      label: "Collapsed",
      desc: "Compact icon rail with hover tooltips",
      icon: <PanelLeftClose className="w-4 h-4" />,
    },
  ];

  const densityOptions: {
    value: UiDensity;
    label: string;
    desc: string;
    icon: React.ReactNode;
  }[] = [
    {
      value: "comfortable",
      label: "Comfortable",
      desc: "Spacious padding for long QA sessions",
      icon: <LayoutGrid className="w-4 h-4" />,
    },
    {
      value: "compact",
      label: "Compact",
      desc: "Tighter spacing to maximize screen density",
      icon: <Sliders className="w-4 h-4" />,
    },
  ];

  return (
    <div className="max-w-4xl w-full mx-auto space-y-6 pb-8">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200/80 dark:border-blue-500/30 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-tight text-slate-900 dark:text-zinc-100 leading-tight">
                Settings &amp; Preferences
              </h1>
              <p className="text-[14px] text-slate-600 dark:text-zinc-400">
                Customize appearance, Monaco editor readability, sidebar behavior, and UI density.
                Saved automatically in your browser.
              </p>
            </div>
          </div>
        </div>

        <Button variant="outline" size="sm" onClick={() => {
          resetPreferences();
          onApplySidebarState?.(false);
        }}>
          <RotateCcw className="w-4 h-4" /> Reset to Defaults
        </Button>
      </div>

      {/* 1. Appearance */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[18px] font-semibold text-slate-900 dark:text-zinc-100">
              Appearance
            </h2>
            <p className="text-[14px] text-slate-600 dark:text-zinc-400">
              Choose how GeoPermits QA Tool looks across forms, inspectors, and toolbars.
            </p>
          </div>
          <Badge tone="blue" className="capitalize">
            Active: {theme}
          </Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {themeOptions.map((opt) => {
            const active = theme === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTheme(opt.value)}
                className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer space-y-3 ${
                  active
                    ? "border-blue-600 dark:border-blue-500 bg-blue-50/40 dark:bg-blue-500/10 ring-2 ring-blue-500/20"
                    : "border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 bg-white dark:bg-zinc-900/50"
                }`}
              >
                <div className={`h-14 rounded-lg border p-2 flex flex-col justify-between ${opt.previewBg}`}>
                  <div className={`h-2.5 w-14 rounded-sm border ${opt.previewBar}`} />
                  <div className="flex gap-1.5">
                    <div className="h-2 w-8 rounded-sm bg-blue-500/80" />
                    <div className="h-2 w-10 rounded-sm bg-slate-400/40" />
                  </div>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                      {opt.icon}
                      {opt.label}
                    </div>
                    <div className="text-[13px] text-slate-500 dark:text-zinc-400 mt-0.5">
                      {opt.desc}
                    </div>
                  </div>
                  {active && (
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* 2. Live JSON Editor Preferences */}
      <Card className="p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="text-[18px] font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <Code2 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            Monaco JSON Editor
          </h2>
          <p className="text-[14px] text-slate-600 dark:text-zinc-400 mt-0.5">
            Adjust code font size and syntax theme for large workflow JSON inspection.
          </p>
        </div>

        {/* Font Size Control */}
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-[15px] font-medium text-slate-800 dark:text-zinc-200 flex items-center gap-2">
              <Type className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
              Editor Font Size
            </label>
            <span className="font-mono text-[14px] font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/15 px-2.5 py-0.5 rounded-md">
              {preferences.editorFontSize}px · Line height {Math.round(preferences.editorFontSize * 1.6)}px
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {fontSizes.map((sz) => {
              const active = preferences.editorFontSize === sz;
              return (
                <button
                  key={sz}
                  type="button"
                  onClick={() => updatePreferences({ editorFontSize: sz })}
                  className={`px-3.5 py-2 rounded-lg border text-[14px] font-mono font-medium transition-all cursor-pointer ${
                    active
                      ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                      : "bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-slate-300 dark:hover:border-zinc-700"
                  }`}
                >
                  {sz}px
                </button>
              );
            })}
          </div>

          {/* Live Code Preview */}
          <div
            style={{
              fontSize: `${preferences.editorFontSize}px`,
              lineHeight: `${Math.round(preferences.editorFontSize * 1.6)}px`,
            }}
            className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#0c0c0f] p-4 font-mono overflow-x-auto"
          >
            <div>
              <span className="text-slate-500 dark:text-zinc-500">{"{"}</span>
            </div>
            <div className="pl-5">
              <span className="text-blue-700 dark:text-sky-400">&quot;WorkflowDescription&quot;</span>
              <span className="text-slate-500 dark:text-zinc-500">: </span>
              <span className="text-emerald-700 dark:text-emerald-400">
                &quot;Commercial Building Permit&quot;
              </span>
              <span className="text-slate-500 dark:text-zinc-500">,</span>
            </div>
            <div className="pl-5">
              <span className="text-blue-700 dark:text-sky-400">&quot;StartingNumber&quot;</span>
              <span className="text-slate-500 dark:text-zinc-500">: </span>
              <span className="text-amber-700 dark:text-amber-300">1000</span>
              <span className="text-slate-500 dark:text-zinc-500">,</span>
            </div>
            <div className="pl-5">
              <span className="text-blue-700 dark:text-sky-400">&quot;AutoContinue&quot;</span>
              <span className="text-slate-500 dark:text-zinc-500">: </span>
              <span className="text-purple-700 dark:text-purple-400">true</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-zinc-500">{"}"}</span>
            </div>
          </div>
        </div>

        {/* Editor Theme Preference */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-zinc-800">
          <label className="block text-[15px] font-medium text-slate-800 dark:text-zinc-200">
            Editor Color Theme
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {editorThemeOptions.map((opt) => {
              const active = preferences.editorTheme === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updatePreferences({ editorTheme: opt.value })}
                  className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? "border-blue-600 dark:border-blue-500 bg-blue-50/50 dark:bg-blue-500/10 ring-1 ring-blue-500/20"
                      : "border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 bg-white dark:bg-zinc-900/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
                      {opt.label}
                    </span>
                    {active && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
                  </div>
                  <p className="text-[13px] text-slate-500 dark:text-zinc-400 mt-0.5">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* 3. Workspace Layout & Density */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-5 space-y-4">
          <div>
            <h2 className="text-[18px] font-semibold text-slate-900 dark:text-zinc-100">
              Sidebar Default State
            </h2>
            <p className="text-[14px] text-slate-600 dark:text-zinc-400 mt-0.5">
              Control whether the navigation sidebar starts expanded or collapsed.
            </p>
          </div>
          <div className="space-y-2.5">
            {sidebarOptions.map((opt) => {
              const active = preferences.sidebarDefaultState === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    updatePreferences({ sidebarDefaultState: opt.value });
                    onApplySidebarState?.(opt.value === "collapsed");
                  }}
                  className={`w-full text-left p-3.5 rounded-xl border flex items-center justify-between gap-3 transition-all cursor-pointer ${
                    active
                      ? "border-blue-600 dark:border-blue-500 bg-blue-50/50 dark:bg-blue-500/10 ring-1 ring-blue-500/20"
                      : "border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 bg-white dark:bg-zinc-900/50"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 flex items-center justify-center shrink-0">
                      {opt.icon}
                    </span>
                    <div>
                      <div className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
                        {opt.label}
                      </div>
                      <div className="text-[13px] text-slate-500 dark:text-zinc-400">{opt.desc}</div>
                    </div>
                  </div>
                  {active && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />}
                </button>
              );
            })}
          </div>
        </Card>

        <Card className="p-5 space-y-4">
          <div>
            <h2 className="text-[18px] font-semibold text-slate-900 dark:text-zinc-100">
              UI Density
            </h2>
            <p className="text-[14px] text-slate-600 dark:text-zinc-400 mt-0.5">
              Adjust card and layout spacing while keeping typography crisp and legible.
            </p>
          </div>
          <div className="space-y-2.5">
            {densityOptions.map((opt) => {
              const active = preferences.uiDensity === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updatePreferences({ uiDensity: opt.value })}
                  className={`w-full text-left p-3.5 rounded-xl border flex items-center justify-between gap-3 transition-all cursor-pointer ${
                    active
                      ? "border-blue-600 dark:border-blue-500 bg-blue-50/50 dark:bg-blue-500/10 ring-1 ring-blue-500/20"
                      : "border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 bg-white dark:bg-zinc-900/50"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 flex items-center justify-center shrink-0">
                      {opt.icon}
                    </span>
                    <div>
                      <div className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
                        {opt.label}
                      </div>
                      <div className="text-[13px] text-slate-500 dark:text-zinc-400">{opt.desc}</div>
                    </div>
                  </div>
                  {active && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />}
                </button>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}

export function AboutGeoPermitsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 dark:bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#111114] rounded-2xl shadow-2xl border border-slate-200 dark:border-zinc-800 max-w-lg w-full overflow-hidden animate-field-in">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <GeoPermitsLogo className="w-9 h-9" />
            <div>
              <h3 className="text-[18px] font-semibold text-slate-900 dark:text-zinc-100 leading-tight">
                GeoPermits QA Testing Tool
              </h3>
              <div className="flex items-center gap-2 mt-0.5">
                <Badge tone="blue">Version {APP_VERSION}</Badge>
                <span className="text-[13px] text-slate-500 dark:text-zinc-400">
                  Client-Side QA Workbench
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-[14px] text-slate-600 dark:text-zinc-300 leading-relaxed">
            Built for municipal permit workflow engineers and QA analysts to validate migrated
            GeoPermits JSON configurations, test conditional routing and fee formulas, and preview
            <code className="mx-1 font-mono text-[13px] bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded">
              MigrationHTMLTemplate
            </code>
            PDF outputs entirely in the browser.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 space-y-1">
              <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" /> Live JSON IDE
              </div>
              <p className="text-slate-500 dark:text-zinc-400">
                Monaco Editor with live form sync, schema diagnostics, and Quick Fix diffs.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 space-y-1">
              <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> 100% Local
              </div>
              <p className="text-slate-500 dark:text-zinc-400">
                Zero server uploads. All JSON workflows and test data stay in your browser.
              </p>
            </div>
          </div>
        </div>

        <div className="px-6 py-3.5 bg-slate-50/80 dark:bg-zinc-900/50 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between">
          <span className="text-[13px] text-slate-500 dark:text-zinc-400 font-mono">
            Build v{APP_VERSION} · QA Simulator
          </span>
          <Button variant="primary" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
