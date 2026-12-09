import type * as MonacoTypes from "monaco-editor";

export function defineGeoPermitsMonacoTheme(monaco: typeof MonacoTypes) {
  monaco.editor.defineTheme("geopermits-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "string.key.json", foreground: "EDEDED" },
      { token: "string.value.json", foreground: "A1A1AA" },
      { token: "number.json", foreground: "D4D4D8" },
      { token: "keyword.json", foreground: "888888" },
      { token: "delimiter.bracket.json", foreground: "888888" },
      { token: "delimiter.colon.json", foreground: "666666" },
      { token: "delimiter.comma.json", foreground: "666666" },
    ],
    colors: {
      "editor.background": "#000000",
      "editor.foreground": "#EDEDED",
      "editor.lineHighlightBackground": "#0A0A0A",
      "editor.lineHighlightBorder": "#1A1A1A",
      "editor.selectionBackground": "#FFFFFF29",
      "editor.inactiveSelectionBackground": "#FFFFFF14",
      "editorCursor.foreground": "#EDEDED",
      "editorLineNumber.foreground": "#525252",
      "editorLineNumber.activeForeground": "#EDEDED",
      "editorIndentGuide.background1": "#181818",
      "editorIndentGuide.activeBackground1": "#2E2E2E",
      "editorWidget.background": "#0A0A0A",
      "editorWidget.border": "#242424",
      "input.background": "#0A0A0A",
      "input.border": "#242424",
      "input.foreground": "#EDEDED",
      "minimap.background": "#000000",
      "scrollbarSlider.background": "#26262680",
      "scrollbarSlider.hoverBackground": "#404040B0",
    },
  });
}
