import type * as MonacoTypes from "monaco-editor";

export function defineGeoPermitsMonacoTheme(monaco: typeof MonacoTypes) {
  monaco.editor.defineTheme("geopermits-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "string.key.json", foreground: "7DD3FC" },
      { token: "string.value.json", foreground: "86EFAC" },
      { token: "number.json", foreground: "FCD34D" },
      { token: "keyword.json", foreground: "C4B5FD" },
      { token: "delimiter.bracket.json", foreground: "94A3B8" },
      { token: "delimiter.colon.json", foreground: "71717A" },
      { token: "delimiter.comma.json", foreground: "71717A" },
    ],
    colors: {
      "editor.background": "#09090b",
      "editor.foreground": "#F4F4F5",
      "editor.lineHighlightBackground": "#141418",
      "editor.lineHighlightBorder": "#27272A",
      "editor.selectionBackground": "#3B82F63D",
      "editor.inactiveSelectionBackground": "#3B82F620",
      "editorCursor.foreground": "#60A5FA",
      "editorLineNumber.foreground": "#52525B",
      "editorLineNumber.activeForeground": "#E4E4E7",
      "editorIndentGuide.background1": "#1F1F24",
      "editorIndentGuide.activeBackground1": "#3F3F46",
      "editorWidget.background": "#111114",
      "editorWidget.border": "#27272A",
      "input.background": "#0F0F12",
      "input.border": "#27272A",
      "input.foreground": "#F4F4F5",
      "minimap.background": "#09090b",
      "scrollbarSlider.background": "#27272A80",
      "scrollbarSlider.hoverBackground": "#3F3F46B0",
    },
  });

  monaco.editor.defineTheme("geopermits-light", {
    base: "vs",
    inherit: true,
    rules: [
      { token: "string.key.json", foreground: "1D4ED8" },
      { token: "string.value.json", foreground: "047857" },
      { token: "number.json", foreground: "B45309" },
      { token: "keyword.json", foreground: "7C3AED" },
      { token: "delimiter.bracket.json", foreground: "64748B" },
      { token: "delimiter.colon.json", foreground: "94A3B8" },
      { token: "delimiter.comma.json", foreground: "94A3B8" },
    ],
    colors: {
      "editor.background": "#FFFFFF",
      "editor.foreground": "#0F172A",
      "editor.lineHighlightBackground": "#F8FAFC",
      "editor.lineHighlightBorder": "#E2E8F0",
      "editor.selectionBackground": "#2563EB26",
      "editor.inactiveSelectionBackground": "#2563EB14",
      "editorCursor.foreground": "#2563EB",
      "editorLineNumber.foreground": "#94A3B8",
      "editorLineNumber.activeForeground": "#0F172A",
      "editorIndentGuide.background1": "#F1F5F9",
      "editorIndentGuide.activeBackground1": "#CBD5E1",
    },
  });
}
