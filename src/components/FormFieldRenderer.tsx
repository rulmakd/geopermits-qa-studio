"use client";

import React, { useState } from "react";
import {
  Building2,
  Calculator,
  Check,
  ChevronDown,
  FileUp,
  Info,
  Search,
  X,
} from "lucide-react";
import {
  isFieldRequired,
  isFieldVisible,
  valueToString,
} from "@/lib/geopermits/evaluator";
import { MOCK_CONTRACTORS } from "@/lib/geopermits/mockData";
import {
  FormField,
  FormValue,
  FormValues,
  MockContractor,
  UploadedFileMock,
} from "@/lib/geopermits/types";
import { SignaturePadField } from "./SignaturePadField";
import { Badge, Button, INPUT_FIELD_CLASS } from "./ui/Primitives";

interface FormFieldRendererProps {
  field: FormField;
  values: FormValues;
  errors: Record<string, string>;
  onChange: (name: string, value: FormValue, isManualCalcEdit?: boolean) => void;
  onBulkChange: (patch: FormValues) => void;
  showQaBadges?: boolean;
  compact?: boolean;
}

export function FormFieldRenderer({
  field,
  values,
  errors,
  onChange,
  onBulkChange,
  showQaBadges = false,
  compact = false,
}: FormFieldRendererProps) {
  const [contractorQuery, setContractorQuery] = useState("");
  const [contractorModalOpen, setContractorModalOpen] = useState(false);

  if (!isFieldVisible(field, values)) {
    return null;
  }

  const type = (field.Type || "text").toLowerCase();
  const required = isFieldRequired(field, values);
  const error = errors[field.Name];
  const label = field.Label && field.Label.trim() !== "" ? field.Label : field.Name;
  const rawValue = values[field.Name];
  const strValue = valueToString(rawValue);
  const isConditional = Boolean(field.ConditionallyVisible && field.ConditionallyVisible.length > 0);

  // FormattedText / static HTML block
  if (type === "formattedtext") {
    const html = field.HTMLContent || field.Content || field.Label || "";
    return (
      <div className="py-1 text-sm text-slate-700 dark:text-[#EDEDED] leading-relaxed animate-field-in">
        <div
          className="prose prose-sm dark:prose-invert max-w-none [&_a]:text-blue-600 dark:[&_a]:text-white [&_a]:underline [&_ul]:list-disc [&_ul]:pl-5"
          dangerouslySetInnerHTML={{ __html: html }}
        />
        {showQaBadges && (
          <div className="mt-1 text-[10px] font-mono text-slate-400 dark:text-[#666666]">
            [{field.Type}] {field.Name}
          </div>
        )}
      </div>
    );
  }

  // Table layout (e.g., Fee Schedules)
  if (type === "table" && field.TableLayout?.Rows) {
    const rows = field.TableLayout.Rows;
    return (
      <div className="space-y-3 animate-field-in">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-[#888888]">
            {label}
          </h4>
          {showQaBadges && (
            <span className="text-[10px] font-mono text-slate-500 dark:text-[#888888] bg-slate-100 dark:bg-[#111111] px-2 py-0.5 rounded-md">
              Table: {field.Name}
            </span>
          )}
        </div>
        <div className="overflow-x-auto border border-slate-200/90 dark:border-[#242424] rounded-xl bg-white dark:bg-[#0A0A0A] shadow-2xs">
          <table className="w-full text-xs border-collapse">
            <tbody>
              {rows.map((row, rIdx) => {
                const isHeader =
                  rIdx === 0 &&
                  row.Cells.every((c) => !c.Entity && Boolean(c.StaticText));
                return (
                  <tr
                    key={rIdx}
                    className={
                      isHeader
                        ? "bg-slate-50/90 dark:bg-[#111111]/80 text-slate-600 dark:text-[#888888] font-semibold border-b border-slate-200/80 dark:border-[#242424]"
                        : "border-b border-slate-100 dark:border-[#242424] last:border-b-0 hover:bg-slate-50/60 dark:hover:bg-[#161616]/50 transition-colors"
                    }
                  >
                    {row.Cells.map((cell, cIdx) => (
                      <td key={cIdx} className="px-3.5 py-2.5 align-middle">
                        {cell.StaticText && (
                          <span
                            className={
                              isHeader
                                ? "text-[10px] uppercase tracking-wider text-slate-500 dark:text-[#888888]"
                                : "text-slate-700 dark:text-[#EDEDED] text-xs"
                            }
                          >
                            {cell.StaticText}
                          </span>
                        )}
                        {cell.Entity && (
                          <FormFieldRenderer
                            field={cell.Entity}
                            values={values}
                            errors={errors}
                            onChange={onChange}
                            onBulkChange={onBulkChange}
                            showQaBadges={showQaBadges}
                            compact
                          />
                        )}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {field.Fields?.map((nested) => (
          <FormFieldRenderer
            key={nested.Name}
            field={nested}
            values={values}
            errors={errors}
            onChange={onChange}
            onBulkChange={onBulkChange}
            showQaBadges={showQaBadges}
          />
        ))}
      </div>
    );
  }

  // Display field (read-only mirror of DisplayFieldCode)
  if (type === "display") {
    const mirrored = field.DisplayFieldCode ? valueToString(values[field.DisplayFieldCode]) : strValue;
    return (
      <div className="space-y-1 animate-field-in">
        <label className="block text-xs font-medium text-slate-600 dark:text-[#888888]">
          {label}
        </label>
        <div className="rounded-lg border border-slate-200 dark:border-[#242424] bg-slate-50/70 dark:bg-black px-3 py-2 text-sm text-slate-800 dark:text-[#EDEDED] min-h-[36px] flex items-center">
          {mirrored || (
            <span className="text-slate-400 dark:text-[#666666] text-xs italic">
              Auto-populated ({field.DisplayFieldCode || field.Name})
            </span>
          )}
        </div>
      </div>
    );
  }

  // Calculated / Fee / Today / Issue-Date
  if (type === "calculated" || type === "fee" || type === "today" || type === "issue-date") {
    const editable = Boolean(field.AllowEdit);
    const isFee = type === "fee" || field.FeeType === "Advanced" || field.Name.toLowerCase().includes("total");
    return (
      <div className="space-y-1 animate-field-in">
        {!compact && (
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-slate-700 dark:text-[#EDEDED] flex items-center gap-1.5">
              <span>
                {label} {required && <span className="text-rose-500 dark:text-rose-400">*</span>}
              </span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-50 dark:bg-[#1A1A1A] text-blue-700 dark:text-white text-[10px] font-medium">
                <Calculator className="w-2.5 h-2.5" />
                {editable ? "Editable Calc" : "Calculated"}
              </span>
            </label>
          </div>
        )}
        <div
          className={`rounded-lg border px-3 ${compact ? "py-1.5" : "py-2"} transition-all ${
            editable
              ? "bg-white dark:bg-[#111111] border-slate-200 dark:border-[#242424] hover:border-slate-300 dark:hover:border-[#3A3A3A] focus-within:border-blue-500 dark:focus-within:border-[#525252] focus-within:ring-2 focus-within:ring-blue-500/15 dark:focus-within:ring-white/10"
              : "bg-slate-50/80 dark:bg-black border-slate-200/80 dark:border-[#242424]"
          } ${error ? "border-rose-400 dark:border-rose-500 ring-2 ring-rose-500/15" : ""}`}
        >
          <div className="flex items-center gap-1.5">
            {isFee && <span className="text-xs text-slate-500 dark:text-[#888888] font-medium">$</span>}
            {editable ? (
              <input
                type="text"
                value={strValue}
                onChange={(e) => onChange(field.Name, e.target.value, true)}
                className="w-full text-sm text-slate-900 dark:text-[#EDEDED] bg-transparent outline-none tabular-nums"
              />
            ) : (
              <span className="text-sm font-semibold text-slate-800 dark:text-[#EDEDED] tabular-nums">
                {strValue || "0"}
              </span>
            )}
          </div>
        </div>
        {showQaBadges && field.FormulaOutputs && (
          <div className="text-[10px] font-mono text-slate-400 dark:text-[#666666] truncate">
            Formula: {field.FormulaOutputs[0]?.Value || "TODAY()"}
          </div>
        )}
        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </div>
    );
  }

  // Radio buttons
  if (type === "radio") {
    const options = field.Options || [];
    return (
      <div className="space-y-2 py-0.5 animate-field-in">
        <div className="flex items-center gap-2">
          <label className="block text-xs font-medium text-slate-700 dark:text-[#EDEDED]">
            {label} {required && <span className="text-rose-500 dark:text-rose-400">*</span>}
          </label>
          {isConditional && showQaBadges && <Badge tone="indigo">Conditional</Badge>}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {options.map((opt) => {
            const optVal = opt.Value ?? opt.Label;
            const checked = strValue === optVal;
            return (
              <label
                key={optVal}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border cursor-pointer transition-all ${
                  checked
                    ? "bg-blue-50/70 dark:bg-[#1A1A1A] border-blue-500/70 dark:border-[#525252] text-slate-900 dark:text-[#EDEDED] ring-1 ring-blue-500/20 dark:ring-[#2E2E2E]"
                    : "bg-white dark:bg-[#111111] border-slate-200 dark:border-[#242424] hover:border-slate-300 dark:hover:border-[#3A3A3A] hover:bg-slate-50/70 dark:hover:bg-[#1A1A1A] text-slate-700 dark:text-[#EDEDED]"
                }`}
              >
                <input
                  type="radio"
                  name={field.Name}
                  value={optVal}
                  checked={checked}
                  onChange={() => onChange(field.Name, optVal)}
                  className="w-4 h-4 text-blue-600 border-slate-300 dark:border-[#3A3A3A] focus:ring-blue-500 accent-blue-600 dark:accent-white cursor-pointer"
                />
                <span className="text-xs font-medium leading-snug">{opt.Label}</span>
              </label>
            );
          })}
        </div>
        {field.HelpText && (
          <p className="text-[11px] text-slate-500 dark:text-[#888888]">{field.HelpText}</p>
        )}
        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </div>
    );
  }

  // Checkbox (supports single or multi-option checklist)
  if (type === "checkbox") {
    const options = field.Options || [];
    const currentArr = Array.isArray(rawValue)
      ? rawValue.map(String)
      : strValue
      ? strValue
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const toggleOption = (optVal: string) => {
      const exists = currentArr.includes(optVal);
      const nextArr = exists
        ? currentArr.filter((v) => v !== optVal)
        : [...currentArr, optVal];
      onChange(field.Name, nextArr);
    };

    return (
      <div className="space-y-2 py-0.5 animate-field-in">
        {!compact && label.trim() !== "" && (
          <label className="block text-xs font-medium text-slate-700 dark:text-[#EDEDED]">
            {label} {required && <span className="text-rose-500 dark:text-rose-400">*</span>}
          </label>
        )}
        <div className="flex flex-col gap-1.5">
          {options.map((opt) => {
            const optVal = opt.Value ?? opt.Label;
            const checked = currentArr.includes(optVal);
            return (
              <label
                key={optVal}
                className={`inline-flex items-start gap-2.5 px-3 py-2 rounded-lg border cursor-pointer transition-all ${
                  checked
                    ? "bg-blue-50/60 dark:bg-[#1A1A1A] border-blue-300 dark:border-[#525252] text-slate-900 dark:text-[#EDEDED]"
                    : "bg-white dark:bg-[#111111] border-slate-200/80 dark:border-[#242424] hover:border-slate-300 dark:hover:border-[#3A3A3A] hover:bg-slate-50/70 dark:hover:bg-[#1A1A1A] text-slate-700 dark:text-[#EDEDED]"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleOption(optVal)}
                  className="mt-0.5 w-4 h-4 rounded text-blue-600 border-slate-300 dark:border-[#3A3A3A] focus:ring-blue-500 accent-blue-600 dark:accent-white cursor-pointer"
                />
                <span className="text-xs font-medium leading-relaxed">{opt.Label}</span>
              </label>
            );
          })}
        </div>
        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </div>
    );
  }

  // Dropdown
  if (type === "dropdown") {
    const options = field.Options || [];
    return (
      <div className="space-y-1.5 animate-field-in">
        {!compact && (
          <label className="block text-xs font-medium text-slate-700 dark:text-[#EDEDED]">
            {label} {required && <span className="text-rose-500 dark:text-rose-400">*</span>}
          </label>
        )}
        <div
          className={`relative rounded-lg border bg-white dark:bg-[#111111] transition-all ${
            error
              ? "border-rose-400 dark:border-rose-500 ring-2 ring-rose-500/15"
              : "border-slate-200 dark:border-[#242424] hover:border-slate-300 dark:hover:border-[#3A3A3A] focus-within:border-blue-500 dark:focus-within:border-[#525252] focus-within:ring-2 focus-within:ring-blue-500/15 dark:focus-within:ring-white/10"
          }`}
        >
          <select
            value={strValue}
            onChange={(e) =>
              onChange(field.Name, e.target.value, Boolean(field.ExternalDataSourceFieldName))
            }
            className="w-full appearance-none text-sm text-slate-900 dark:text-[#EDEDED] dark:[color-scheme:dark] bg-transparent px-3 py-2 pr-8 outline-none cursor-pointer"
          >
            <option value="" className="dark:bg-[#0A0A0A]">
              -- Select --
            </option>
            {options.map((opt) => (
              <option
                key={opt.Value ?? opt.Label}
                value={opt.Value ?? opt.Label}
                className="dark:bg-[#0A0A0A]"
              >
                {opt.Label}
              </option>
            ))}
          </select>
          <ChevronDown className="w-4 h-4 text-slate-400 dark:text-[#666666] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
        </div>
        {field.HelpText && !compact && (
          <p className="text-[11px] text-slate-500 dark:text-[#888888]">{field.HelpText}</p>
        )}
        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </div>
    );
  }

  // Select Contractor
  if (type === "select-contractor") {
    const prefix = field.Name;
    const tplPrefix = field.MatchedTemplateCode || field.Name;
    const selectedBusiness = valueToString(values[`${prefix}_BUSINESS_NAME`]);
    const filteredContractors = MOCK_CONTRACTORS.filter((c) => {
      const q = contractorQuery.toLowerCase();
      if (!q) return true;
      return (
        c.BUSINESS_NAME.toLowerCase().includes(q) ||
        c.CONTACT_NAME.toLowerCase().includes(q) ||
        c.PROF_LIC_NUM.toLowerCase().includes(q)
      );
    });

    const applyContractor = (c: MockContractor) => {
      const patch: FormValues = {
        [prefix]: c.BUSINESS_NAME,
        [`${prefix}_BUSINESS_NAME`]: c.BUSINESS_NAME,
        [`${prefix}_CONTACT_NAME`]: c.CONTACT_NAME,
        [`${prefix}_PROF_LIC_NUM`]: c.PROF_LIC_NUM,
        [`${prefix}_PROF_HIC_NUM`]: c.PROF_HIC_NUM,
        [`${prefix}_EMAIL`]: c.EMAIL,
        [`${prefix}_PHONE`]: c.PHONE,
        [`${prefix}_ADDRESS`]: c.ADDRESS,
        [`${prefix}_CITY`]: c.CITY,
        [`${prefix}_STATE`]: c.STATE,
        [`${prefix}_ZIP`]: c.ZIP,
      };
      if (tplPrefix && tplPrefix !== prefix) {
        patch[`${tplPrefix}_BUSINESS_NAME`] = c.BUSINESS_NAME;
        patch[`${tplPrefix}_CONTACT_NAME`] = c.CONTACT_NAME;
        patch[`${tplPrefix}_PROF_LIC_NUM`] = c.PROF_LIC_NUM;
        patch[`${tplPrefix}_PROF_HIC_NUM`] = c.PROF_HIC_NUM;
        patch[`${tplPrefix}_EMAIL`] = c.EMAIL;
        patch[`${tplPrefix}_PHONE`] = c.PHONE;
      }
      onBulkChange(patch);
      setContractorModalOpen(false);
    };

    const clearContractor = () => {
      const patch: FormValues = {
        [prefix]: "",
        [`${prefix}_BUSINESS_NAME`]: "",
        [`${prefix}_CONTACT_NAME`]: "",
        [`${prefix}_PROF_LIC_NUM`]: "",
        [`${prefix}_PROF_HIC_NUM`]: "",
      };
      if (tplPrefix && tplPrefix !== prefix) {
        patch[`${tplPrefix}_BUSINESS_NAME`] = "";
        patch[`${tplPrefix}_CONTACT_NAME`] = "";
        patch[`${tplPrefix}_PROF_LIC_NUM`] = "";
        patch[`${tplPrefix}_PROF_HIC_NUM`] = "";
      }
      onBulkChange(patch);
    };

    return (
      <div className="border border-slate-200 dark:border-[#242424] rounded-xl p-4 bg-slate-50/70 dark:bg-[#0A0A0A] space-y-3 animate-field-in">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-[#EDEDED]">
              {label} {required && <span className="text-rose-500 dark:text-rose-400">*</span>}
            </div>
            {field.ContractorTypes && field.ContractorTypes.length > 0 && (
              <div className="text-[11px] text-slate-500 dark:text-[#888888] mt-0.5">
                Required license type: {field.ContractorTypes.join(", ")}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              size="xs"
              onClick={() => setContractorModalOpen((v) => !v)}
            >
              <Search className="w-3 h-3" />
              {selectedBusiness ? "Change Contractor" : "Select Contractor"}
            </Button>
            {selectedBusiness && (
              <Button variant="outline" size="xs" onClick={clearContractor}>
                <X className="w-3 h-3" /> Clear
              </Button>
            )}
          </div>
        </div>

        {selectedBusiness ? (
          <div className="bg-white dark:bg-black border border-emerald-200 dark:border-emerald-500/35 rounded-lg p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-slate-500 dark:text-[#888888]">Business:</span>{" "}
              <strong className="text-slate-900 dark:text-[#EDEDED]">{selectedBusiness}</strong>
            </div>
            <div>
              <span className="text-slate-500 dark:text-[#888888]">Contact:</span>{" "}
              <strong className="text-slate-900 dark:text-[#EDEDED]">
                {valueToString(values[`${prefix}_CONTACT_NAME`])}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 dark:text-[#888888]">License #:</span>{" "}
              <strong className="font-mono text-slate-900 dark:text-[#EDEDED]">
                {valueToString(values[`${prefix}_PROF_LIC_NUM`]) || "—"}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 dark:text-[#888888]">Phone:</span>{" "}
              <strong className="text-slate-900 dark:text-[#EDEDED]">
                {valueToString(values[`${prefix}_PHONE`]) || "—"}
              </strong>
            </div>
          </div>
        ) : (
          <div className="text-xs text-slate-500 dark:text-[#888888] italic">
            No contractor selected.{" "}
            {field.AllowNotListedOption ? "Leave empty to test manual-input route." : ""}
          </div>
        )}

        {contractorModalOpen && (
          <div className="bg-white dark:bg-black border border-slate-200 dark:border-[#242424] rounded-xl p-3 space-y-2 shadow-sm animate-field-in">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#666666] absolute left-2.5 top-2" />
              <input
                type="text"
                value={contractorQuery}
                onChange={(e) => setContractorQuery(e.target.value)}
                placeholder="Filter mock contractors by business, contact, or license #..."
                className={`w-full rounded-lg pl-8 pr-3 py-1.5 text-xs ${INPUT_FIELD_CLASS}`}
              />
            </div>
            <div className="divide-y divide-slate-100 dark:divide-[#1F1F1F] max-h-48 overflow-y-auto">
              {filteredContractors.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => applyContractor(c)}
                  className="w-full text-left py-2 px-2.5 hover:bg-blue-50/70 dark:hover:bg-[#161616] rounded-lg flex items-center justify-between gap-2 cursor-pointer transition-colors"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-[#EDEDED] flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-blue-600 dark:text-white" />
                      {c.BUSINESS_NAME}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#888888]">
                      {c.CONTACT_NAME} · Lic: {c.PROF_LIC_NUM} · {c.TYPES.join(", ")}
                    </div>
                  </div>
                  <span className="text-[11px] text-blue-600 dark:text-white font-semibold">
                    Select
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </div>
    );
  }

  // Signature
  if (type === "signature") {
    return (
      <SignaturePadField
        label={label}
        required={required}
        value={strValue}
        imagePathValue={valueToString(values[`${field.Name}_imagePath`])}
        error={error}
        onChange={(signerName, imageDataUrl) => {
          onBulkChange({
            [field.Name]: signerName,
            [`${field.Name}_imagePath`]: imageDataUrl,
          });
        }}
      />
    );
  }

  // File Upload
  if (type === "file") {
    const fileVal =
      rawValue && typeof rawValue === "object" && "name" in rawValue
        ? (rawValue as UploadedFileMock)
        : null;
    return (
      <div className="space-y-1.5 animate-field-in">
        <div
          className={`border border-dashed rounded-xl p-3.5 bg-white dark:bg-[#111111] transition-all ${
            error
              ? "border-rose-400 dark:border-rose-500 bg-rose-50/20 dark:bg-rose-500/10"
              : "border-slate-300 dark:border-[#242424] hover:border-blue-400 dark:hover:border-white/60"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-slate-800 dark:text-[#EDEDED]">
                {label} {required && <span className="text-rose-500 dark:text-rose-400">*</span>}
              </div>
              {field.FileTypes && (
                <div className="text-[11px] text-slate-500 dark:text-[#888888] mt-0.5">
                  Allowed: {field.FileTypes}
                </div>
              )}
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#0A0A0A] hover:bg-slate-200/80 dark:hover:bg-[#1A1A1A] border border-transparent dark:border-[#242424] text-slate-700 dark:text-[#EDEDED] text-xs font-medium cursor-pointer transition-colors">
              <FileUp className="w-3.5 h-3.5" />
              {fileVal ? "Replace File" : "Choose File"}
              <input
                type="file"
                className="hidden"
                accept={
                  field.FileTypes
                    ? field.FileTypes.split(",")
                        .map((ext) => `.${ext.trim()}`)
                        .join(",")
                    : undefined
                }
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    onChange(field.Name, { name: f.name, size: f.size, type: f.type });
                  }
                }}
              />
            </label>
          </div>
          {fileVal && (
            <div className="mt-2.5 flex items-center justify-between bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 rounded-lg px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Check className="w-3.5 h-3.5" />
                {fileVal.name} ({Math.max(1, Math.round(fileVal.size / 1024))} KB)
              </span>
              <button
                type="button"
                onClick={() => onChange(field.Name, null)}
                className="text-slate-500 dark:text-[#888888] hover:text-rose-600 dark:hover:text-rose-400 font-medium cursor-pointer"
              >
                Remove
              </button>
            </div>
          )}
        </div>
        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </div>
    );
  }

  // Textarea (or multiline text)
  if (type === "textarea" || field.Multiline) {
    return (
      <div className="space-y-1.5 animate-field-in">
        {!compact && (
          <label className="block text-xs font-medium text-slate-700 dark:text-[#EDEDED]">
            {label} {required && <span className="text-rose-500 dark:text-rose-400">*</span>}
          </label>
        )}
        <div
          className={`rounded-lg border bg-white dark:bg-[#111111] px-3 py-2 transition-all ${
            error
              ? "border-rose-400 dark:border-rose-500 ring-2 ring-rose-500/15"
              : "border-slate-200 dark:border-[#242424] hover:border-slate-300 dark:hover:border-[#3A3A3A] focus-within:border-blue-500 dark:focus-within:border-[#525252] focus-within:ring-2 focus-within:ring-blue-500/15 dark:focus-within:ring-white/10"
          }`}
        >
          <textarea
            rows={3}
            value={strValue}
            maxLength={field.MaxLength || undefined}
            placeholder={compact ? label : undefined}
            onChange={(e) =>
              onChange(field.Name, e.target.value, Boolean(field.ExternalDataSourceFieldName))
            }
            className="w-full text-sm text-slate-900 dark:text-[#EDEDED] placeholder:text-slate-400 dark:placeholder:text-[#666666] bg-transparent outline-none resize-y"
          />
        </div>
        {field.HelpText && (
          <p className="text-[11px] text-slate-500 dark:text-[#888888] flex items-center gap-1">
            <Info className="w-3 h-3 shrink-0" /> {field.HelpText}
          </p>
        )}
        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </div>
    );
  }

  // Standard clean SaaS inputs (text, number, currency, email, phone, date)
  const htmlInputType =
    type === "number" || type === "currency"
      ? "number"
      : type === "email"
      ? "email"
      : type === "phone"
      ? "tel"
      : type === "date"
      ? "date"
      : "text";

  return (
    <div className="space-y-1.5 animate-field-in">
      {!compact && (
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-medium text-slate-700 dark:text-[#EDEDED] truncate">
            {label} {required && <span className="text-rose-500 dark:text-rose-400">*</span>}
          </label>
          {isConditional && showQaBadges && (
            <span className="text-[10px] font-medium text-indigo-600 dark:text-neutral-200 bg-indigo-50 dark:bg-[#1A1A1A] px-1.5 py-0.5 rounded">
              Conditional
            </span>
          )}
        </div>
      )}
      <div
        className={`rounded-lg border bg-white dark:bg-[#111111] px-3 ${compact ? "py-1.5" : "py-2"} transition-all ${
          error
            ? "border-rose-400 dark:border-rose-500 ring-2 ring-rose-500/15"
            : "border-slate-200 dark:border-[#242424] hover:border-slate-300 dark:hover:border-[#3A3A3A] focus-within:border-blue-500 dark:focus-within:border-[#525252] focus-within:ring-2 focus-within:ring-blue-500/15 dark:focus-within:ring-white/10"
        }`}
      >
        <div className="flex items-center gap-1.5">
          {type === "currency" && (
            <span className="text-xs text-slate-500 dark:text-[#888888] font-medium">$</span>
          )}
          <input
            type={htmlInputType}
            value={strValue}
            min={field.MinValue}
            max={field.MaxValue}
            maxLength={field.MaxLength || undefined}
            placeholder={compact ? label : undefined}
            onChange={(e) =>
              onChange(field.Name, e.target.value, Boolean(field.ExternalDataSourceFieldName))
            }
            className="w-full text-sm text-slate-900 dark:text-[#EDEDED] dark:[color-scheme:dark] placeholder:text-slate-400 dark:placeholder:text-[#666666] bg-transparent outline-none"
          />
        </div>
      </div>
      {field.HelpText && !compact && (
        <p className="text-[11px] text-slate-500 dark:text-[#888888]">{field.HelpText}</p>
      )}
      {showQaBadges && (
        <div className="text-[10px] font-mono text-slate-400 dark:text-[#666666]">
          {field.Name} ({field.Type})
        </div>
      )}
      {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
    </div>
  );
}
