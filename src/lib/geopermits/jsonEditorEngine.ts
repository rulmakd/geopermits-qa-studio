import {
  buildTemplateCodeIndex,
  flattenActivityFields,
  isKnownSystemToken,
} from "./evaluator";
import { DiagnosticIssue, FormField, WorkflowDefinition } from "./types";
import { validateWorkflowJson } from "./validator";

export interface JsonSyntaxErrorInfo {
  message: string;
  line: number;
  column: number;
  offset?: number;
}

export interface LocatedIssue extends DiagnosticIssue {
  line: number;
  column: number;
  endLine: number;
  endColumn: number;
  source: "syntax" | "geopermits";
}

export interface JsonValidationResult {
  validSyntax: boolean;
  syntaxError: JsonSyntaxErrorInfo | null;
  parsed: WorkflowDefinition | null;
  issues: LocatedIssue[];
  summary: {
    errors: number;
    warnings: number;
    info: number;
  };
}

export interface QuickFixProposal {
  id: string;
  title: string;
  description: string;
  category: "syntax" | "format" | "schema" | "options" | "conditions";
  safe: boolean;
  beforeText: string;
  afterText: string;
  affectedCount: number;
}

export interface DiffLine {
  type: "context" | "removed" | "added";
  oldLine?: number;
  newLine?: number;
  text: string;
}

/**
 * Convert a 0-based character offset in text into 1-based line and column.
 */
export function offsetToLineCol(text: string, offset: number): { line: number; column: number } {
  const safeOffset = Math.max(0, Math.min(offset, text.length));
  const slice = text.slice(0, safeOffset);
  const lines = slice.split("\n");
  return {
    line: lines.length,
    column: lines[lines.length - 1].length + 1,
  };
}

/**
 * Parse JSON text and return exact 1-based line/column if a syntax error occurs.
 */
export function parseJsonWithLineInfo(text: string): {
  parsed: WorkflowDefinition | null;
  syntaxError: JsonSyntaxErrorInfo | null;
} {
  if (!text.trim()) {
    return {
      parsed: null,
      syntaxError: {
        message: "JSON content is empty.",
        line: 1,
        column: 1,
      },
    };
  }

  try {
    const raw = JSON.parse(text) as WorkflowDefinition;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return {
        parsed: null,
        syntaxError: {
          message: "Root JSON value must be a GeoPermits workflow object ({ ... }).",
          line: 1,
          column: 1,
        },
      };
    }
    return { parsed: raw, syntaxError: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid JSON syntax";

    // V8/Chrome format: "... at position 1234" or "... line 10 column 5"
    const lineColMatch = msg.match(/line\s+(\d+)\s+column\s+(\d+)/i);
    if (lineColMatch) {
      return {
        parsed: null,
        syntaxError: {
          message: msg,
          line: Math.max(1, Number(lineColMatch[1])),
          column: Math.max(1, Number(lineColMatch[2])),
        },
      };
    }

    const posMatch = msg.match(/position\s+(\d+)/i);
    if (posMatch) {
      const offset = Number(posMatch[1]);
      const lc = offsetToLineCol(text, offset);
      return {
        parsed: null,
        syntaxError: {
          message: msg,
          line: lc.line,
          column: lc.column,
          offset,
        },
      };
    }

    return {
      parsed: null,
      syntaxError: {
        message: msg,
        line: 1,
        column: 1,
      },
    };
  }
}

interface LineIndex {
  lines: string[];
  activityLines: Map<string, number>;
  fieldLines: Map<string, number[]>;
  keyValueLines: Array<{ line: number; text: string }>;
}

/**
 * Single-pass lightweight line index over raw JSON text so errors jump to accurate lines.
 */
function buildJsonLineIndex(text: string): LineIndex {
  const lines = text.split("\n");
  const activityLines = new Map<string, number>();
  const fieldLines = new Map<string, number[]>();
  const keyValueLines: Array<{ line: number; text: string }> = [];

  const actRegex = /"ActivityName"\s*:\s*"([^"]*)"/;
  const nameRegex = /"Name"\s*:\s*"([^"]*)"/;

  for (let i = 0; i < lines.length; i++) {
    const lineText = lines[i];
    const lineNum = i + 1;

    const actMatch = lineText.match(actRegex);
    if (actMatch && actMatch[1]) {
      if (!activityLines.has(actMatch[1])) {
        activityLines.set(actMatch[1], lineNum);
      }
    }

    const nameMatch = lineText.match(nameRegex);
    if (nameMatch && nameMatch[1]) {
      const list = fieldLines.get(nameMatch[1]) || [];
      list.push(lineNum);
      fieldLines.set(nameMatch[1], list);
    }

    if (lineText.includes(":")) {
      keyValueLines.push({ line: lineNum, text: lineText });
    }
  }

  return { lines, activityLines, fieldLines, keyValueLines };
}

function findBestLine(
  index: LineIndex,
  opts: {
    activityName?: string;
    fieldName?: string;
    searchKey?: string;
    searchValue?: string;
  }
): { line: number; column: number; endColumn: number } {
  const { activityName, fieldName, searchKey, searchValue } = opts;
  const actStartLine = activityName ? index.activityLines.get(activityName) || 1 : 1;

  // Determine search start line: prefer field line after activity start
  let anchorLine = actStartLine;
  if (fieldName) {
    const candidates = index.fieldLines.get(fieldName);
    if (candidates && candidates.length > 0) {
      const afterAct = candidates.find((ln) => ln >= actStartLine);
      anchorLine = afterAct ?? candidates[0];
    }
  }

  // If searching for a specific key/value near anchorLine, scan forward up to 80 lines
  if (searchKey || searchValue) {
    const maxScan = Math.min(index.lines.length, anchorLine + 80);
    for (let i = Math.max(0, anchorLine - 5); i < maxScan; i++) {
      const lt = index.lines[i];
      const keyOk = !searchKey || lt.includes(`"${searchKey}"`);
      const valOk = !searchValue || lt.includes(searchValue);
      if (keyOk && valOk) {
        const col = lt.search(/\S/) + 1;
        return {
          line: i + 1,
          column: Math.max(1, col),
          endColumn: Math.max(2, lt.length + 1),
        };
      }
    }
  }

  const lineContent = index.lines[anchorLine - 1] || "";
  const firstNonSpace = lineContent.search(/\S/);
  return {
    line: anchorLine,
    column: firstNonSpace >= 0 ? firstNonSpace + 1 : 1,
    endColumn: Math.max(2, lineContent.length + 1),
  };
}

const VALID_FIELD_TYPES = new Set([
  "text",
  "textarea",
  "number",
  "currency",
  "email",
  "phone",
  "date",
  "today",
  "issue-date",
  "dropdown",
  "radio",
  "checkbox",
  "file",
  "signature",
  "select-contractor",
  "calculated",
  "display",
  "formattedtext",
  "table",
  "fee",
]);

const VALUE_OPTIONAL_OPERATORS = new Set(["EXISTS", "NOT_EXISTS"]);

/**
 * Full GeoPermits JSON syntax + schema/workflow validation with 1-based line numbers.
 */
export function validateGeoPermitsJsonText(text: string, fileName: string): JsonValidationResult {
  const { parsed, syntaxError } = parseJsonWithLineInfo(text);

  if (syntaxError || !parsed) {
    const lines = text.split("\n");
    const errLineContent = lines[(syntaxError?.line || 1) - 1] || "";
    const issue: LocatedIssue = {
      id: "syntax-1",
      severity: "error",
      category: "schema",
      title: "JSON Syntax Error",
      message: syntaxError?.message || "Invalid JSON syntax.",
      line: syntaxError?.line || 1,
      column: syntaxError?.column || 1,
      endLine: syntaxError?.line || 1,
      endColumn: Math.max((syntaxError?.column || 1) + 1, errLineContent.length + 1),
      source: "syntax",
    };
    return {
      validSyntax: false,
      syntaxError,
      parsed: null,
      issues: [issue],
      summary: { errors: 1, warnings: 0, info: 0 },
    };
  }

  const index = buildJsonLineIndex(text);
  const locatedIssues: LocatedIssue[] = [];
  let seq = 1;

  // 1. Run base workflow validator and map every issue to a line number
  if (Array.isArray(parsed.Activities)) {
    const baseReport = validateWorkflowJson(parsed, fileName);
    for (const issue of baseReport.issues) {
      let searchKey: string | undefined;
      if (issue.title.includes("MigrationHTMLTemplate")) searchKey = "MigrationHTMLTemplate";
      else if (issue.title.includes("DisplayFieldCode")) searchKey = "DisplayFieldCode";
      else if (issue.category === "conditions") searchKey = "Conditionally";
      else if (issue.category === "formulas") searchKey = "FormulaOutputs";
      else if (issue.category === "routing") searchKey = "Routes";

      const loc = findBestLine(index, {
        activityName: issue.activityName,
        fieldName: issue.fieldName,
        searchKey,
      });

      locatedIssues.push({
        ...issue,
        line: loc.line,
        column: loc.column,
        endLine: loc.line,
        endColumn: loc.endColumn,
        source: "geopermits",
      });
    }
  } else {
    locatedIssues.push({
      id: `editor-extra-${seq++}`,
      severity: "error",
      category: "schema",
      title: "Missing Activities array",
      message: "Workflow JSON must include a top-level \"Activities\" array.",
      line: 1,
      column: 1,
      endLine: 1,
      endColumn: 2,
      source: "geopermits",
    });
  }

  // 2. Additional fine-grained GeoPermits checks requested for Live JSON Editor
  const activities = Array.isArray(parsed.Activities) ? parsed.Activities : [];
  const activityNameSet = new Set(activities.map((a) => a.ActivityName).filter(Boolean));
  const fieldIndex = buildTemplateCodeIndex(parsed);
  const dbFieldOccurrences = new Map<string, Array<{ activityName: string; fieldName: string }>>();

  if (parsed.AutoVoidGoBeyondActivityName && !activityNameSet.has(parsed.AutoVoidGoBeyondActivityName)) {
    const loc = findBestLine(index, { searchKey: "AutoVoidGoBeyondActivityName" });
    locatedIssues.push({
      id: `editor-extra-${seq++}`,
      severity: "error",
      category: "routing",
      title: "Invalid AutoVoidGoBeyondActivityName reference",
      message: `AutoVoidGoBeyondActivityName "${parsed.AutoVoidGoBeyondActivityName}" does not match any ActivityName.`,
      line: loc.line,
      column: loc.column,
      endLine: loc.line,
      endColumn: loc.endColumn,
      source: "geopermits",
    });
  }

  for (const act of activities) {
    const actType = (act.Type || "form").toLowerCase();

    if ((actType === "form" || !act.Type) && !Array.isArray(act.Fields)) {
      const loc = findBestLine(index, { activityName: act.ActivityName });
      locatedIssues.push({
        id: `editor-extra-${seq++}`,
        severity: "warning",
        category: "schema",
        title: "Form activity missing Fields array",
        message: `Form activity "${act.ActivityName}" does not define a Fields array.`,
        activityName: act.ActivityName,
        line: loc.line,
        column: loc.column,
        endLine: loc.line,
        endColumn: loc.endColumn,
        source: "geopermits",
      });
    }

    const fields = flattenActivityFields(act.Fields);
    for (const f of fields) {
      const ft = (f.Type || "").toLowerCase();

      // Missing Label check (exclude formattedtext/table/display where label can be optional)
      if (
        f.Name &&
        ft !== "formattedtext" &&
        ft !== "table" &&
        (!f.Label || f.Label.trim() === "")
      ) {
        const loc = findBestLine(index, {
          activityName: act.ActivityName,
          fieldName: f.Name,
          searchKey: "Label",
        });
        locatedIssues.push({
          id: `editor-extra-${seq++}`,
          severity: "warning",
          category: "schema",
          title: "Field missing Label",
          message: `Field "${f.Name}" in "${act.ActivityName}" has an empty or missing Label.`,
          activityName: act.ActivityName,
          fieldName: f.Name,
          line: loc.line,
          column: loc.column,
          endLine: loc.line,
          endColumn: loc.endColumn,
          source: "geopermits",
        });
      }

      // Invalid Required type (e.g. "true" string instead of boolean)
      if (f.Required !== undefined && typeof f.Required !== "boolean") {
        const loc = findBestLine(index, {
          activityName: act.ActivityName,
          fieldName: f.Name,
          searchKey: "Required",
        });
        locatedIssues.push({
          id: `editor-extra-${seq++}`,
          severity: "error",
          category: "schema",
          title: "Invalid Required value type",
          message: `Field "${f.Name}" has non-boolean Required value (${JSON.stringify(f.Required)}). Expected true or false.`,
          activityName: act.ActivityName,
          fieldName: f.Name,
          line: loc.line,
          column: loc.column,
          endLine: loc.line,
          endColumn: loc.endColumn,
          source: "geopermits",
        });
      }

      // Field type casing / validity check
      if (f.Type && f.Type !== ft && VALID_FIELD_TYPES.has(ft)) {
        const loc = findBestLine(index, {
          activityName: act.ActivityName,
          fieldName: f.Name,
          searchKey: "Type",
        });
        locatedIssues.push({
          id: `editor-extra-${seq++}`,
          severity: "info",
          category: "schema",
          title: "Non-lowercase field Type",
          message: `Field "${f.Name}" uses Type "${f.Type}". Standard GeoPermits JSON uses lowercase "${ft}".`,
          activityName: act.ActivityName,
          fieldName: f.Name,
          line: loc.line,
          column: loc.column,
          endLine: loc.line,
          endColumn: loc.endColumn,
          source: "geopermits",
        });
      }

      // DBField and DBTable consistency checks
      if (f.DBField && !f.DBTable) {
        const loc = findBestLine(index, {
          activityName: act.ActivityName,
          fieldName: f.Name,
          searchKey: "DBField",
        });
        locatedIssues.push({
          id: `editor-extra-${seq++}`,
          severity: "warning",
          category: "schema",
          title: "DBField set without DBTable",
          message: `Field "${f.Name}" specifies DBField "${f.DBField}" but DBTable is empty or missing.`,
          activityName: act.ActivityName,
          fieldName: f.Name,
          line: loc.line,
          column: loc.column,
          endLine: loc.line,
          endColumn: loc.endColumn,
          source: "geopermits",
        });
      }
      if (f.DBTable && !f.DBField) {
        const loc = findBestLine(index, {
          activityName: act.ActivityName,
          fieldName: f.Name,
          searchKey: "DBTable",
        });
        locatedIssues.push({
          id: `editor-extra-${seq++}`,
          severity: "warning",
          category: "schema",
          title: "DBTable set without DBField",
          message: `Field "${f.Name}" specifies DBTable "${f.DBTable}" but DBField is empty or missing.`,
          activityName: act.ActivityName,
          fieldName: f.Name,
          line: loc.line,
          column: loc.column,
          endLine: loc.line,
          endColumn: loc.endColumn,
          source: "geopermits",
        });
      }
      if (f.DBField && /\s/.test(f.DBField)) {
        const loc = findBestLine(index, {
          activityName: act.ActivityName,
          fieldName: f.Name,
          searchKey: "DBField",
        });
        locatedIssues.push({
          id: `editor-extra-${seq++}`,
          severity: "error",
          category: "schema",
          title: "Invalid whitespace in DBField",
          message: `DBField "${f.DBField}" on "${f.Name}" contains spaces, which breaks database mapping.`,
          activityName: act.ActivityName,
          fieldName: f.Name,
          line: loc.line,
          column: loc.column,
          endLine: loc.line,
          endColumn: loc.endColumn,
          source: "geopermits",
        });
      }
      if (f.DBField && f.DBTable) {
        const key = `${f.DBTable}.${f.DBField}`;
        const arr = dbFieldOccurrences.get(key) || [];
        arr.push({ activityName: act.ActivityName, fieldName: f.Name });
        dbFieldOccurrences.set(key, arr);
      }

      // Dropdown / Radio / Checkbox option validation
      if ((ft === "dropdown" || ft === "radio" || ft === "checkbox") && Array.isArray(f.Options)) {
        const seenValues = new Set<string>();
        f.Options.forEach((opt, optIdx) => {
          const val = opt?.Value ?? "";
          const lbl = opt?.Label ?? "";
          if (!lbl.trim() || !String(val).trim()) {
            const loc = findBestLine(index, {
              activityName: act.ActivityName,
              fieldName: f.Name,
              searchKey: "Options",
            });
            locatedIssues.push({
              id: `editor-extra-${seq++}`,
              severity: "error",
              category: "schema",
              title: "Invalid choice option",
              message: `Option #${optIdx + 1} on "${f.Name}" (${f.Type}) is missing a non-empty Label or Value.`,
              activityName: act.ActivityName,
              fieldName: f.Name,
              line: loc.line,
              column: loc.column,
              endLine: loc.line,
              endColumn: loc.endColumn,
              source: "geopermits",
            });
          } else {
            const norm = String(val).trim();
            if (seenValues.has(norm)) {
              const loc = findBestLine(index, {
                activityName: act.ActivityName,
                fieldName: f.Name,
                searchValue: `"${norm}"`,
              });
              locatedIssues.push({
                id: `editor-extra-${seq++}`,
                severity: "warning",
                category: "schema",
                title: "Duplicate option Value",
                message: `Field "${f.Name}" has duplicate option Value "${norm}".`,
                activityName: act.ActivityName,
                fieldName: f.Name,
                line: loc.line,
                column: loc.column,
                endLine: loc.line,
                endColumn: loc.endColumn,
                source: "geopermits",
              });
            }
            seenValues.add(norm);
          }
        });
      }

      // Conditional visibility / required missing value check
      const checkCondValues = (
        conds: FormField["ConditionallyVisible"],
        propName: "ConditionallyVisible" | "ConditionallyRequired"
      ) => {
        for (const c of conds || []) {
          const op = (c.Operator || "").toUpperCase();
          if (
            c.Field &&
            !VALUE_OPTIONAL_OPERATORS.has(op) &&
            (c.Value === undefined || c.Value === null || String(c.Value) === "")
          ) {
            const loc = findBestLine(index, {
              activityName: act.ActivityName,
              fieldName: f.Name,
              searchKey: propName,
            });
            locatedIssues.push({
              id: `editor-extra-${seq++}`,
              severity: "warning",
              category: "conditions",
              title: `${propName} missing comparison Value`,
              message: `Condition on "${f.Name}" checking "${c.Field}" with operator "${c.Operator}" has an empty Value.`,
              activityName: act.ActivityName,
              fieldName: f.Name,
              line: loc.line,
              column: loc.column,
              endLine: loc.line,
              endColumn: loc.endColumn,
              source: "geopermits",
            });
          }
          // Warn if condition compares against an option Value that doesn't exist on the target choice field
          if (c.Field && c.Value !== undefined && c.Value !== null && String(c.Value) !== "" && (op === "IS" || op === "EQUALS" || op === "IS_NOT" || op === "NOT_EQUALS")) {
            const target = fieldIndex.get(c.Field);
            if (target && Array.isArray(target.Options) && target.Options.length > 0) {
              const targetVal = String(c.Value).trim().toLowerCase();
              const valid = target.Options.some(
                (o) =>
                  (o.Value ?? "").trim().toLowerCase() === targetVal ||
                  (o.Label ?? "").trim().toLowerCase() === targetVal
              );
              if (!valid && !isKnownSystemToken(c.Field, parsed)) {
                const loc = findBestLine(index, {
                  activityName: act.ActivityName,
                  fieldName: f.Name,
                  searchValue: String(c.Value),
                });
                locatedIssues.push({
                  id: `editor-extra-${seq++}`,
                  severity: "warning",
                  category: "conditions",
                  title: "Condition value not in target Options",
                  message: `${propName} on "${f.Name}" compares "${c.Field}" to "${c.Value}", which is not in "${c.Field}"'s Options.`,
                  activityName: act.ActivityName,
                  fieldName: f.Name,
                  line: loc.line,
                  column: loc.column,
                  endLine: loc.line,
                  endColumn: loc.endColumn,
                  source: "geopermits",
                });
              }
            }
          }
        }
      };

      checkCondValues(f.ConditionallyVisible, "ConditionallyVisible");
      checkCondValues(f.ConditionallyRequired, "ConditionallyRequired");
    }
  }

  for (const [dbKey, refs] of dbFieldOccurrences.entries()) {
    if (refs.length > 1) {
      const first = refs[0];
      const loc = findBestLine(index, {
        activityName: first.activityName,
        fieldName: first.fieldName,
        searchKey: "DBField",
      });
      locatedIssues.push({
        id: `editor-extra-${seq++}`,
        severity: "warning",
        category: "schema",
        title: `Duplicate DB mapping "${dbKey}"`,
        message: `Multiple fields map to ${dbKey}: ${refs.map((r) => r.fieldName).join(", ")}.`,
        activityName: first.activityName,
        fieldName: first.fieldName,
        line: loc.line,
        column: loc.column,
        endLine: loc.line,
        endColumn: loc.endColumn,
        source: "geopermits",
      });
    }
  }

  // Sort issues by severity (error -> warning -> info), then line number
  const rank = { error: 0, warning: 1, info: 2 };
  locatedIssues.sort((a, b) => rank[a.severity] - rank[b.severity] || a.line - b.line);

  return {
    validSyntax: true,
    syntaxError: null,
    parsed,
    issues: locatedIssues,
    summary: {
      errors: locatedIssues.filter((i) => i.severity === "error").length,
      warnings: locatedIssues.filter((i) => i.severity === "warning").length,
      info: locatedIssues.filter((i) => i.severity === "info").length,
    },
  };
}

function humanizeFieldName(name: string): string {
  return name
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Generates non-destructive Quick Fix proposals with explicit before/after text.
 */
export function generateQuickFixes(text: string): QuickFixProposal[] {
  const proposals: QuickFixProposal[] = [];

  // 1. Fix trailing commas in JSON if syntax currently fails
  const { parsed: initialParsed } = parseJsonWithLineInfo(text);
  if (!initialParsed) {
    const trailingFixed = text.replace(/,(\s*[}\]])/g, "$1");
    if (trailingFixed !== text) {
      const retry = parseJsonWithLineInfo(trailingFixed);
      if (retry.parsed) {
        proposals.push({
          id: "fix-trailing-commas",
          title: "Remove trailing commas",
          description: "Removes invalid trailing commas before closing } or ] brackets.",
          category: "syntax",
          safe: true,
          beforeText: text,
          afterText: trailingFixed,
          affectedCount: 1,
        });
      }
    }
    return proposals;
  }

  // 2. Pretty-print formatting check
  const formatted = JSON.stringify(initialParsed, null, 2);
  if (formatted.trim() !== text.trim()) {
    proposals.push({
      id: "fix-format-json",
      title: "Format & indent JSON (2 spaces)",
      description: "Normalizes indentation and whitespace for cleaner diffing and reading.",
      category: "format",
      safe: true,
      beforeText: text,
      afterText: formatted,
      affectedCount: 1,
    });
  }

  // 3. Normalize non-boolean Required / AllowEdit / VisibleToApplicant
  {
    const clone = JSON.parse(JSON.stringify(initialParsed)) as WorkflowDefinition;
    let count = 0;
    for (const act of clone.Activities || []) {
      for (const f of flattenActivityFields(act.Fields)) {
        const rec = f as unknown as Record<string, unknown>;
        if (typeof rec.Required === "string") {
          rec.Required = rec.Required.toLowerCase() === "true";
          count++;
        }
        if (typeof rec.AllowEdit === "string") {
          rec.AllowEdit = rec.AllowEdit.toLowerCase() === "true";
          count++;
        }
      }
    }
    if (count > 0) {
      proposals.push({
        id: "fix-boolean-flags",
        title: `Convert ${count} stringified boolean(s) to true/false`,
        description: "Converts \"true\" / \"false\" string values on Required or AllowEdit to native JSON booleans.",
        category: "schema",
        safe: true,
        beforeText: text,
        afterText: JSON.stringify(clone, null, 2),
        affectedCount: count,
      });
    }
  }

  // 4. Normalize field Type casing to lowercase
  {
    const clone = JSON.parse(JSON.stringify(initialParsed)) as WorkflowDefinition;
    let count = 0;
    for (const act of clone.Activities || []) {
      for (const f of flattenActivityFields(act.Fields)) {
        if (f.Type && f.Type !== f.Type.toLowerCase() && VALID_FIELD_TYPES.has(f.Type.toLowerCase())) {
          f.Type = f.Type.toLowerCase();
          count++;
        }
      }
    }
    if (count > 0) {
      proposals.push({
        id: "fix-field-type-casing",
        title: `Normalize ${count} field Type(s) to lowercase`,
        description: "Standardizes uppercase/mixed-case field types (e.g., \"Dropdown\" → \"dropdown\").",
        category: "schema",
        safe: true,
        beforeText: text,
        afterText: JSON.stringify(clone, null, 2),
        affectedCount: count,
      });
    }
  }

  // 5. Fill missing Label from Name
  {
    const clone = JSON.parse(JSON.stringify(initialParsed)) as WorkflowDefinition;
    let count = 0;
    for (const act of clone.Activities || []) {
      for (const f of flattenActivityFields(act.Fields)) {
        const ft = (f.Type || "").toLowerCase();
        if (f.Name && ft !== "formattedtext" && ft !== "table" && (!f.Label || f.Label.trim() === "")) {
          f.Label = humanizeFieldName(f.Name);
          count++;
        }
      }
    }
    if (count > 0) {
      proposals.push({
        id: "fix-missing-labels",
        title: `Populate ${count} missing field Label(s)`,
        description: "Generates readable labels from each field's Name where Label is empty or missing.",
        category: "schema",
        safe: true,
        beforeText: text,
        afterText: JSON.stringify(clone, null, 2),
        affectedCount: count,
      });
    }
  }

  // 6. Fix choice Options missing Value or Label
  {
    const clone = JSON.parse(JSON.stringify(initialParsed)) as WorkflowDefinition;
    let count = 0;
    for (const act of clone.Activities || []) {
      for (const f of flattenActivityFields(act.Fields)) {
        const ft = (f.Type || "").toLowerCase();
        if ((ft === "dropdown" || ft === "radio" || ft === "checkbox") && Array.isArray(f.Options)) {
          for (const opt of f.Options) {
            if (opt.Label && (!opt.Value || opt.Value.trim() === "")) {
              opt.Value = opt.Label;
              count++;
            } else if (opt.Value && (!opt.Label || opt.Label.trim() === "")) {
              opt.Label = opt.Value;
              count++;
            }
          }
        }
      }
    }
    if (count > 0) {
      proposals.push({
        id: "fix-choice-options",
        title: `Repair ${count} dropdown/radio/checkbox Option(s)`,
        description: "Copies Label ↔ Value when one side of an option is blank.",
        category: "options",
        safe: true,
        beforeText: text,
        afterText: JSON.stringify(clone, null, 2),
        affectedCount: count,
      });
    }
  }

  // 7. Trim accidental whitespace in DBField / DBTable
  {
    const clone = JSON.parse(JSON.stringify(initialParsed)) as WorkflowDefinition;
    let count = 0;
    for (const act of clone.Activities || []) {
      for (const f of flattenActivityFields(act.Fields)) {
        if (f.DBField && /\s/.test(f.DBField)) {
          f.DBField = f.DBField.trim().replace(/\s+/g, "_");
          count++;
        }
        if (f.DBTable && f.DBTable !== f.DBTable.trim()) {
          f.DBTable = f.DBTable.trim();
          count++;
        }
      }
    }
    if (count > 0) {
      proposals.push({
        id: `fix-dbfield-whitespace`,
        title: `Sanitize ${count} DBField/DBTable name(s)`,
        description: "Trims whitespace and replaces spaces with underscores in DBField identifiers.",
        category: "schema",
        safe: true,
        beforeText: text,
        afterText: JSON.stringify(clone, null, 2),
        affectedCount: count,
      });
    }
  }

  return proposals;
}

/**
 * Compute a concise Myers-style line diff for before/after preview in the Quick Fix modal.
 */
export function computeLineDiff(beforeText: string, afterText: string, contextLines = 2): DiffLine[] {
  const a = beforeText.split("\n");
  const b = afterText.split("\n");

  // Fast common prefix/suffix trim so large JSON files diff instantaneously
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    start++;
  }
  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA--;
    endB--;
  }

  const midA = a.slice(start, endA + 1);
  const midB = b.slice(start, endB + 1);

  // If the middle slice is small enough, run LCS; otherwise emit block diff
  const result: DiffLine[] = [];
  const ctxStart = Math.max(0, start - contextLines);
  for (let i = ctxStart; i < start; i++) {
    result.push({ type: "context", oldLine: i + 1, newLine: i + 1, text: a[i] });
  }

  if (midA.length <= 250 && midB.length <= 250) {
    const m = midA.length;
    const n = midB.length;
    const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        dp[i][j] =
          midA[i] === midB[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) {
        result.push({
          type: "context",
          oldLine: start + i + 1,
          newLine: start + j + 1,
          text: midA[i],
        });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        result.push({ type: "removed", oldLine: start + i + 1, text: midA[i] });
        i++;
      } else {
        result.push({ type: "added", newLine: start + j + 1, text: midB[j] });
        j++;
      }
    }
    while (i < m) {
      result.push({ type: "removed", oldLine: start + i + 1, text: midA[i] });
      i++;
    }
    while (j < n) {
      result.push({ type: "added", newLine: start + j + 1, text: midB[j] });
      j++;
    }
  } else {
    for (let i = 0; i < midA.length; i++) {
      result.push({ type: "removed", oldLine: start + i + 1, text: midA[i] });
    }
    for (let j = 0; j < midB.length; j++) {
      result.push({ type: "added", newLine: start + j + 1, text: midB[j] });
    }
  }

  const ctxEnd = Math.min(a.length, endA + 1 + contextLines);
  for (let i = endA + 1; i < ctxEnd; i++) {
    const newLineNum = i - (endA - endB) + 1;
    result.push({ type: "context", oldLine: i + 1, newLine: newLineNum, text: a[i] });
  }

  // Collapse long unchanged context runs (> 6 lines) inside LCS result
  const compacted: DiffLine[] = [];
  let contextRun: DiffLine[] = [];
  const flushContext = () => {
    if (contextRun.length <= contextLines * 2 + 1) {
      compacted.push(...contextRun);
    } else {
      compacted.push(...contextRun.slice(0, contextLines));
      compacted.push({
        type: "context",
        text: `... ${contextRun.length - contextLines * 2} unchanged lines ...`,
      });
      compacted.push(...contextRun.slice(-contextLines));
    }
    contextRun = [];
  };

  for (const line of result) {
    if (line.type === "context" && !line.text.startsWith("... ")) {
      contextRun.push(line);
    } else {
      flushContext();
      compacted.push(line);
    }
  }
  flushContext();

  return compacted;
}
