import type * as MonacoTypes from "monaco-editor";

export function defineGeoPermitsMonacoTheme(monaco: typeof MonacoTypes) {
  monaco.editor.defineTheme("geopermits-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "string.key.json", foreground: "FFFFFF" },
      { token: "string.value.json", foreground: "D4D4D4" },
      { token: "number.json", foreground: "E5E5E5" },
      { token: "keyword.json", foreground: "A3A3A3" },
      { token: "delimiter.bracket.json", foreground: "A3A3A3" },
      { token: "delimiter.colon.json", foreground: "737373" },
      { token: "delimiter.comma.json", foreground: "737373" },
    ],
    colors: {
      "editor.background": "#0A0A0A",
      "editor.foreground": "#FAFAFA",
      "editor.lineHighlightBackground": "#141414",
      "editor.lineHighlightBorder": "#1F1F1F",
      "editor.selectionBackground": "#FFFFFF30",
      "editor.inactiveSelectionBackground": "#FFFFFF18",
      "editorCursor.foreground": "#FFFFFF",
      "editorLineNumber.foreground": "#525252",
      "editorLineNumber.activeForeground": "#FAFAFA",
      "editorIndentGuide.background1": "#1F1F1F",
      "editorIndentGuide.activeBackground1": "#333333",
      "editorWidget.background": "#161616",
      "editorWidget.border": "#2A2A2A",
      "input.background": "#1C1C1C",
      "input.border": "#2A2A2A",
      "input.foreground": "#FAFAFA",
      "minimap.background": "#0A0A0A",
      "scrollbarSlider.background": "#33333380",
      "scrollbarSlider.hoverBackground": "#525252B0",
    },
  });
}
