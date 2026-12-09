import {
  ActivityRoute,
  FormField,
  FormValue,
  FormValues,
  FormulaOutput,
  WorkflowActivity,
  WorkflowCondition,
  WorkflowDefinition,
} from "./types";

export function flattenActivityFields(fields?: FormField[] | null): FormField[] {
  const result: FormField[] = [];
  if (!fields) return result;
  for (const field of fields) {
    result.push(field);
    if (field.TableLayout?.Rows) {
      for (const row of field.TableLayout.Rows) {
        for (const cell of row.Cells || []) {
          if (cell.Entity) {
            result.push(...flattenActivityFields([cell.Entity]));
          }
        }
      }
    }
    if (field.ChildFields?.length) {
      result.push(...flattenActivityFields(field.ChildFields));
    }
    if (field.Fields?.length) {
      result.push(...flattenActivityFields(field.Fields));
    }
  }
  return result;
}

export function flattenAllWorkflowFields(workflow: WorkflowDefinition): FormField[] {
  const result: FormField[] = [];
  for (const act of workflow.Activities || []) {
    result.push(...flattenActivityFields(act.Fields));
  }
  return result;
}

export function buildTemplateCodeIndex(workflow: WorkflowDefinition): Map<string, FormField> {
  const map = new Map<string, FormField>();
  for (const field of flattenAllWorkflowFields(workflow)) {
    if (field.Name) map.set(field.Name, field);
    if (field.MatchedTemplateCode) map.set(field.MatchedTemplateCode, field);
  }
  return map;
}

export function isValuePresent(val: FormValue): boolean {
  if (val === undefined || val === null) return false;
  if (typeof val === "string") return val.trim().length > 0;
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return !Number.isNaN(val);
  if (typeof val === "object" && "name" in val) return Boolean(val.name);
  return true;
}

export function valueToString(val: FormValue): string {
  if (val === undefined || val === null) return "";
  if (Array.isArray(val)) return val.join(", ");
  if (typeof val === "object" && "name" in val) return val.name;
  return String(val);
}

export function evaluateCondition(cond: WorkflowCondition, values: FormValues): boolean {
  const rawVal = values[cond.Field];
  const op = (cond.Operator || "EQUALS").toUpperCase();
  const target = cond.Value !== undefined && cond.Value !== null ? String(cond.Value) : "";

  if (op === "EXISTS") {
    return isValuePresent(rawVal);
  }
  if (op === "NOT_EXISTS") {
    return !isValuePresent(rawVal);
  }

  const arrVal = Array.isArray(rawVal) ? rawVal.map(String) : null;
  const strVal = valueToString(rawVal).trim();
  const targetTrim = target.trim();

  switch (op) {
    case "IS":
    case "EQUALS":
      if (arrVal) return arrVal.some((v) => v.trim().toLowerCase() === targetTrim.toLowerCase());
      return strVal.toLowerCase() === targetTrim.toLowerCase();

    case "IS_NOT":
    case "NOT_EQUALS":
      if (arrVal) return !arrVal.some((v) => v.trim().toLowerCase() === targetTrim.toLowerCase());
      return strVal.toLowerCase() !== targetTrim.toLowerCase();

    case "CONTAINS":
      if (arrVal) return arrVal.some((v) => v.toLowerCase().includes(targetTrim.toLowerCase()));
      return strVal.toLowerCase().includes(targetTrim.toLowerCase());

    case "NOT_CONTAINS":
      if (arrVal) return !arrVal.some((v) => v.toLowerCase().includes(targetTrim.toLowerCase()));
      return !strVal.toLowerCase().includes(targetTrim.toLowerCase());

    case "GREATER_THAN": {
      const a = Number(strVal);
      const b = Number(targetTrim);
      return !Number.isNaN(a) && !Number.isNaN(b) && a > b;
    }

    case "GREATER_THAN_OR_EQUAL": {
      const a = Number(strVal);
      const b = Number(targetTrim);
      return !Number.isNaN(a) && !Number.isNaN(b) && a >= b;
    }

    case "LESS_THAN": {
      const a = Number(strVal);
      const b = Number(targetTrim);
      return !Number.isNaN(a) && !Number.isNaN(b) && a < b;
    }

    case "LESS_THAN_OR_EQUAL": {
      const a = Number(strVal);
      const b = Number(targetTrim);
      return !Number.isNaN(a) && !Number.isNaN(b) && a <= b;
    }

    default:
      return strVal.toLowerCase() === targetTrim.toLowerCase();
  }
}

export function evaluateConditionList(
  conditions: WorkflowCondition[] | null | undefined,
  values: FormValues,
  logicalOperator?: string,
  conditionMatch?: string
): boolean {
  if (!conditions || conditions.length === 0) return true;
  const isOr =
    logicalOperator?.toUpperCase() === "OR" ||
    conditionMatch?.toLowerCase() === "any" ||
    conditions.some((c) => c.LogicalOperator?.toUpperCase() === "OR" || c.ConditionMatch?.toLowerCase() === "any");

  if (isOr) {
    return conditions.some((c) => evaluateCondition(c, values));
  }
  return conditions.every((c) => evaluateCondition(c, values));
}

export function isFieldVisible(field: FormField, values: FormValues): boolean {
  if (!field.ConditionallyVisible || field.ConditionallyVisible.length === 0) return true;
  return evaluateConditionList(field.ConditionallyVisible, values);
}

export function isFieldRequired(field: FormField, values: FormValues): boolean {
  if (!isFieldVisible(field, values)) return false;
  if (field.Required) return true;
  if (field.ConditionallyRequired && field.ConditionallyRequired.length > 0) {
    return evaluateConditionList(field.ConditionallyRequired, values);
  }
  return false;
}

function getTodayFormatted(): string {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const yyyy = now.getFullYear();
  return `${mm}/${dd}/${yyyy}`;
}

export function evaluateFormulaExpression(expr: string, values: FormValues): string {
  const trimmed = (expr ?? "").trim();
  if (!trimmed) return "";

  if (/^TODAY\(\s*\)$/i.test(trimmed)) {
    return getTodayFormatted();
  }

  // Exact string literal like "Hatfield"
  if (/^"[^"]*"$/.test(trimmed)) {
    return trimmed.slice(1, -1);
  }

  // Pure single variable interpolation like ${OwnerName}
  const singleVar = trimmed.match(/^\$\{([A-Za-z0-9_.\s-]+)\}$/);
  if (singleVar) {
    return valueToString(values[singleVar[1].trim()]);
  }

  // String concatenation using & e.g. ${GENERATED_APPLICATION_NUMBER} & "-PCO"
  if (trimmed.includes("&") && !/[+\-*/()]/.test(trimmed.replace(/\$\{[^}]+\}|"[^"]*"/g, ""))) {
    const parts = trimmed.split("&").map((part) => {
      const p = part.trim();
      if (/^"[^"]*"$/.test(p)) return p.slice(1, -1);
      if (/^'[^']*'$/.test(p)) return p.slice(1, -1);
      const m = p.match(/^\$\{([^}]+)\}$/);
      if (m) return valueToString(values[m[1].trim()]);
      return p;
    });
    return parts.join("");
  }

  // Check if expression looks mathematical (contains ROUND, MAX, MIN, ABS, or math operators outside tokens/quotes)
  const stripped = trimmed.replace(/\$\{[^}]+\}|"[^"]*"/g, "0");
  const looksMath =
    /\b(ROUND|MAX|MIN|ABS|FLOOR|CEIL)\s*\(/i.test(trimmed) ||
    /^[0-9\s+\-*/().,]+$/.test(stripped);

  if (looksMath) {
    try {
      const replaced = trimmed
        .replace(/TODAY\(\s*\)/gi, () => JSON.stringify(getTodayFormatted()))
        .replace(/\$\{([^}]+)\}/g, (_, key: string) => {
          const raw = values[key.trim()];
          const n = Number(valueToString(raw).replace(/[^0-9.-]/g, ""));
          return Number.isFinite(n) && valueToString(raw).trim() !== "" ? String(n) : "0";
        });

      const ROUND = (num: number, dec = 0) => {
        const factor = Math.pow(10, dec);
        return Math.round((Number(num) + Number.EPSILON) * factor) / factor;
      };
      const MAX = (...args: number[]) => Math.max(...args.map((a) => Number(a) || 0));
      const MIN = (...args: number[]) => Math.min(...args.map((a) => Number(a) || 0));
      const ABS = (n: number) => Math.abs(Number(n) || 0);
      const FLOOR = (n: number) => Math.floor(Number(n) || 0);
      const CEIL = (n: number) => Math.ceil(Number(n) || 0);

      // Safe evaluation only if replaced contains allowed identifiers & math chars
      const safeCheck = replaced.replace(/\b(ROUND|MAX|MIN|ABS|FLOOR|CEIL)\b/gi, "");
      if (!/[^0-9+\-*/().,\s]/.test(safeCheck)) {
        const fn = new Function(
          "ROUND",
          "MAX",
          "MIN",
          "ABS",
          "FLOOR",
          "CEIL",
          `"use strict"; return (${replaced});`
        );
        const res = fn(ROUND, MAX, MIN, ABS, FLOOR, CEIL);
        if (typeof res === "number" && Number.isFinite(res)) {
          return String(res);
        }
      }
    } catch {
      // Fallback to template interpolation below
    }
  }

  // Fallback: interpolate any ${...} inside plain text
  return trimmed.replace(/\$\{([^}]+)\}/g, (_, key: string) => {
    return valueToString(values[key.trim()]);
  });
}

export function evaluateFormulaOutputs(outputs: FormulaOutput[] | null | undefined, values: FormValues): string {
  if (!outputs || outputs.length === 0) return "";
  for (const out of outputs) {
    if (out.IsOtherwise) continue;
    if (!out.Conditions || out.Conditions.length === 0) {
      return evaluateFormulaExpression(out.Value ?? "", values);
    }
    if (evaluateConditionList(out.Conditions, values, out.LogicalOperator, out.ConditionMatch)) {
      return evaluateFormulaExpression(out.Value ?? "", values);
    }
  }
  const otherwise = outputs.find((o) => o.IsOtherwise);
  if (otherwise) {
    return evaluateFormulaExpression(otherwise.Value ?? "", values);
  }
  return "";
}

export function recomputeCalculatedValues(
  workflow: WorkflowDefinition,
  baseValues: FormValues,
  editedCalculatedFields: Set<string> = new Set()
): FormValues {
  const next: FormValues = { ...baseValues };
  const allFields = flattenAllWorkflowFields(workflow);

  // Run multiple passes to resolve chained calculated & external-source dependencies (up to 4 passes)
  const lowerKeyMap = new Map<string, string>();
  for (const k of Object.keys(next)) {
    lowerKeyMap.set(k.toLowerCase(), k);
  }

  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (const field of allFields) {
      const t = (field.Type || "").toLowerCase();

      if (field.ExternalDataSourceFieldName && !editedCalculatedFields.has(field.Name)) {
        const directKey =
          next[field.ExternalDataSourceFieldName] !== undefined
            ? field.ExternalDataSourceFieldName
            : lowerKeyMap.get(field.ExternalDataSourceFieldName.toLowerCase());
        if (directKey && next[directKey] !== undefined) {
          const extVal = valueToString(next[directKey]);
          if (extVal !== valueToString(next[field.Name])) {
            next[field.Name] = extVal;
            lowerKeyMap.set(field.Name.toLowerCase(), field.Name);
            changed = true;
          }
        }
      }

      if (t === "today" && !isValuePresent(next[field.Name])) {
        next[field.Name] = getTodayFormatted();
        lowerKeyMap.set(field.Name.toLowerCase(), field.Name);
        changed = true;
        continue;
      }
      if (t === "issue-date" && field.FormulaOutputs?.length) {
        const computed = evaluateFormulaOutputs(field.FormulaOutputs, next);
        if (computed !== valueToString(next[field.Name])) {
          next[field.Name] = computed;
          changed = true;
        }
        continue;
      }
      if ((t === "calculated" || t === "fee") && field.FormulaOutputs?.length) {
        if (field.AllowEdit && editedCalculatedFields.has(field.Name)) {
          continue;
        }
        const computed = evaluateFormulaOutputs(field.FormulaOutputs, next);
        if (computed !== valueToString(next[field.Name])) {
          next[field.Name] = computed;
          changed = true;
        }
      }
      if (t === "display" && field.DisplayFieldCode) {
        const displayVal = valueToString(next[field.DisplayFieldCode]);
        if (displayVal !== valueToString(next[field.Name])) {
          next[field.Name] = displayVal;
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  return next;
}

export function computeEstimatedFee(workflow: WorkflowDefinition, values: FormValues): number {
  const allFields = flattenAllWorkflowFields(workflow);
  const feeField = allFields.find((f) => (f.Type || "").toLowerCase() === "fee");
  if (feeField) {
    const num = Number(valueToString(values[feeField.Name]).replace(/[^0-9.-]/g, ""));
    if (Number.isFinite(num)) return num;
  }
  if (values["FeeTotal"] !== undefined) {
    const num = Number(valueToString(values["FeeTotal"]).replace(/[^0-9.-]/g, ""));
    if (Number.isFinite(num)) return num;
  }
  if (values["FeeSubtotal"] !== undefined) {
    const num = Number(valueToString(values["FeeSubtotal"]).replace(/[^0-9.-]/g, ""));
    if (Number.isFinite(num)) return num;
  }
  return 0;
}

export function resolveNextActivity(
  workflow: WorkflowDefinition,
  currentActivity: WorkflowActivity,
  values: FormValues
): { nextActivity: WorkflowActivity | null; matchedRoute: ActivityRoute | null; reason: string } {
  const routes = currentActivity.Routes || [];
  if (routes.length > 0) {
    for (const route of routes) {
      if (route.IsOtherwise) continue;
      if (!route.Conditions || route.Conditions.length === 0) {
        const target = workflow.Activities.find((a) => a.ActivityName === route.ToActivity) || null;
        return {
          nextActivity: target,
          matchedRoute: route,
          reason: `Unconditional route "${route.Name}"`,
        };
      }
      if (evaluateConditionList(route.Conditions, values, route.LogicalOperator, route.ConditionMatch)) {
        const target = workflow.Activities.find((a) => a.ActivityName === route.ToActivity) || null;
        return {
          nextActivity: target,
          matchedRoute: route,
          reason: `Matched route "${route.Name}"`,
        };
      }
    }

    const otherwiseRoute = routes.find((r) => r.IsOtherwise);
    if (otherwiseRoute) {
      const target = workflow.Activities.find((a) => a.ActivityName === otherwiseRoute.ToActivity) || null;
      return {
        nextActivity: target,
        matchedRoute: otherwiseRoute,
        reason: `Fallback default route "${otherwiseRoute.Name}"`,
      };
    }
    return {
      nextActivity: null,
      matchedRoute: null,
      reason: "No route condition matched and no IsOtherwise route is defined",
    };
  }

  // Empty Routes -> sequential next activity unless End/AutoSubmit
  if ((currentActivity.Type || "").toLowerCase() === "end" || currentActivity.AutoSubmit) {
    return { nextActivity: null, matchedRoute: null, reason: "End of workflow branch" };
  }

  const idx = workflow.Activities.findIndex((a) => a.ActivityName === currentActivity.ActivityName);
  if (idx >= 0 && idx + 1 < workflow.Activities.length) {
    return {
      nextActivity: workflow.Activities[idx + 1],
      matchedRoute: null,
      reason: "Sequential fallthrough (empty Routes array)",
    };
  }

  return { nextActivity: null, matchedRoute: null, reason: "End of activity list" };
}

export function validateActivityFields(
  activity: WorkflowActivity,
  values: FormValues
): Record<string, string> {
  const errors: Record<string, string> = {};
  const fields = flattenActivityFields(activity.Fields);
  for (const field of fields) {
    const t = (field.Type || "").toLowerCase();
    if (t === "display" || t === "formattedtext" || t === "calculated" || t === "table") continue;
    if (!isFieldVisible(field, values)) continue;
    const req = isFieldRequired(field, values);
    const val = values[field.Name];
    if (req && !isValuePresent(val)) {
      errors[field.Name] = `${field.Label || field.Name} is required.`;
      continue;
    }
    if (isValuePresent(val)) {
      const str = valueToString(val);
      if (field.MinLength && field.MinLength > 0 && str.length < field.MinLength) {
        errors[field.Name] = `${field.Label || field.Name} must be at least ${field.MinLength} characters.`;
      }
      if (field.MaxLength && field.MaxLength > 0 && str.length > field.MaxLength) {
        errors[field.Name] = `${field.Label || field.Name} must be at most ${field.MaxLength} characters.`;
      }
      if ((t === "number" || t === "currency") && field.MinValue !== undefined) {
        const n = Number(str);
        if (!Number.isNaN(n) && n < field.MinValue) {
          errors[field.Name] = `${field.Label || field.Name} must be >= ${field.MinValue}.`;
        }
      }
      if (t === "email" && str && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str)) {
        errors[field.Name] = `Please enter a valid email address.`;
      }
    }
  }
  return errors;
}

export function renderMigrationHTML(
  htmlTemplate: string,
  workflow: WorkflowDefinition,
  values: FormValues
): { renderedHtml: string; missingTokens: string[]; resolvedTokens: Record<string, string> } {
  const index = buildTemplateCodeIndex(workflow);
  const missingTokens: string[] = [];
  const resolvedTokens: Record<string, string> = {};

  const renderedHtml = htmlTemplate.replace(/\$\{([^}]+)\}/g, (full, rawKey: string) => {
    const key = rawKey.trim();

    // Signature image path token
    if (key.endsWith("_imagePath")) {
      const sigFieldName = key.replace(/_imagePath$/, "");
      const sigVal = values[key] ?? values[sigFieldName + "_imagePath"] ?? values[sigFieldName];
      const str = valueToString(sigVal);
      if (str.startsWith("data:image/") || str.startsWith("http")) {
        resolvedTokens[key] = "[Signature Image]";
        return `<img src="${str}" alt="${sigFieldName} Signature" style="max-height:48px;max-width:200px;object-fit:contain;" />`;
      }
      resolvedTokens[key] = str || "";
      return str ? `<span style="font-family:Georgia,serif;font-style:italic;font-size:13px;">${escapeHtml(str)}</span>` : "";
    }

    let val: FormValue = values[key];
    if (val === undefined) {
      const mapped = index.get(key);
      if (mapped) {
        val = values[mapped.Name];
      }
    }

    if (val !== undefined && val !== null) {
      const str = valueToString(val);
      resolvedTokens[key] = str;
      return escapeHtml(str);
    }

    // Check if it's a known field or system variable with empty value vs completely missing from workflow
    const isKnownField = index.has(key) || isKnownSystemToken(key, workflow);
    if (!isKnownField && !missingTokens.includes(key)) {
      missingTokens.push(key);
    }
    resolvedTokens[key] = "";
    return "";
  });

  return { renderedHtml, missingTokens, resolvedTokens };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function isKnownSystemToken(token: string, workflow: WorkflowDefinition): boolean {
  const systemTokens = new Set([
    "APPLICATION_NUMBER",
    "GENERATED_APPLICATION_NUMBER",
    "TOTAL_FEES_PAID",
    "RECEIPT_NUMBER",
    "PAID_DATE",
    "PAID_AMOUNT",
    "WORKFLOW_NAME",
    "DEPARTMENT",
  ]);
  if (systemTokens.has(token)) return true;
  if (token.startsWith("PARCEL_SEARCH_") || token.startsWith("APPLICANT_")) return true;
  if (token.endsWith("_imagePath")) return true;
  if (token.endsWith("_USER") || token.endsWith("_DECISION")) return true;

  // Contractor sub-fields like CSLSelection_PROF_LIC_NUM, CLICENSESELECTION_CONTACT_NAME
  const allFields = flattenAllWorkflowFields(workflow);
  const contractorFields = allFields.filter((f) => (f.Type || "").toLowerCase() === "select-contractor");
  const subSuffixes = [
    "_BUSINESS_NAME",
    "_CONTACT_NAME",
    "_PROF_LIC_NUM",
    "_PROF_HIC_NUM",
    "_EMAIL",
    "_PHONE",
    "_ADDRESS",
    "_CITY",
    "_STATE",
    "_ZIP",
  ];
  for (const cf of contractorFields) {
    const names = [cf.Name, cf.MatchedTemplateCode].filter(Boolean) as string[];
    for (const n of names) {
      if (subSuffixes.some((s) => token.toUpperCase() === (n + s).toUpperCase())) {
        return true;
      }
    }
  }
  return false;
}
