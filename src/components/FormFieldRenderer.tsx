"use client";

import React, { useState } from "react";
import { Building2, Calculator, Check, FileUp, Info, Search, X } from "lucide-react";
import {
  isFieldRequired,
  isFieldVisible,
  valueToString,
} from "@/lib/geopermits/evaluator";
import { MOCK_CONTRACTORS } from "@/lib/geopermits/mockData";
import { FormField, FormValue, FormValues, MockContractor, UploadedFileMock } from "@/lib/geopermits/types";
import { SignaturePadField } from "./SignaturePadField";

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

  // FormattedText / static HTML block
  if (type === "formattedtext") {
    const html = field.HTMLContent || field.Content || field.Label || "";
    return (
      <div className="py-1.5 text-sm text-slate-700 leading-relaxed">
        <div
          className="prose prose-sm max-w-none [&_a]:text-[#1976d2] [&_a]:underline [&_ul]:list-disc [&_ul]:pl-5"
          dangerouslySetInnerHTML={{ __html: html }}
        />
        {showQaBadges && (
          <div className="mt-1 text-[10px] font-mono text-slate-400">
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
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-slate-800">{label}</h4>
          {showQaBadges && (
            <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
              Table: {field.Name}
            </span>
          )}
        </div>
        <div className="overflow-x-auto border border-slate-200 rounded-md bg-white">
          <table className="w-full text-sm border-collapse">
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
                        ? "bg-slate-100 text-slate-700 font-semibold border-b border-slate-200"
                        : "border-b border-slate-100 last:border-b-0 hover:bg-slate-50/60"
                    }
                  >
                    {row.Cells.map((cell, cIdx) => (
                      <td key={cIdx} className="px-3 py-2 align-middle">
                        {cell.StaticText && (
                          <span className={isHeader ? "text-xs uppercase tracking-wide" : "text-slate-700"}>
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
      <div className="relative border border-slate-300 rounded bg-slate-50 px-3 pt-3.5 pb-2">
        <span className="absolute -top-2.5 left-2.5 bg-slate-50 px-1 text-xs text-slate-500">
          {label}
        </span>
        <div className="text-sm text-slate-800 min-h-[20px]">
          {mirrored || <span className="text-slate-400 italic">Auto-populated ({field.DisplayFieldCode || field.Name})</span>}
        </div>
      </div>
    );
  }

  // Calculated / Fee / Today / Issue-Date
  if (type === "calculated" || type === "fee" || type === "today" || type === "issue-date") {
    const editable = Boolean(field.AllowEdit);
    const isFee = type === "fee" || field.FeeType === "Advanced" || field.Name.toLowerCase().includes("total");
    return (
      <div className="space-y-1">
        <div
          className={`relative border rounded px-3 ${compact ? "py-1.5" : "pt-3.5 pb-2"} ${
            editable ? "bg-white border-slate-400" : "bg-slate-50 border-slate-300"
          } ${error ? "border-red-500" : ""}`}
        >
          {!compact && (
            <span className="absolute -top-2.5 left-2.5 bg-white px-1 text-xs text-slate-600 flex items-center gap-1">
              {label} {required && <span className="text-red-600">*</span>}
              <Calculator className="w-3 h-3 text-[#1976d2]" />
            </span>
          )}
          <div className="flex items-center gap-1.5">
            {isFee && <span className="text-xs text-slate-500 font-medium">$</span>}
            {editable ? (
              <input
                type="text"
                value={strValue}
                onChange={(e) => onChange(field.Name, e.target.value, true)}
                className="w-full text-sm text-slate-900 bg-transparent outline-none"
              />
            ) : (
              <span className="text-sm font-medium text-slate-800">
                {strValue || "0"}
              </span>
            )}
          </div>
        </div>
        {showQaBadges && field.FormulaOutputs && (
          <div className="text-[10px] font-mono text-slate-400 truncate">
            Formula: {field.FormulaOutputs[0]?.Value || "TODAY()"}
          </div>
        )}
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    );
  }

  // Radio buttons
  if (type === "radio") {
    const options = field.Options || [];
    return (
      <div className="space-y-2 py-1">
        <label className="block text-sm font-medium text-slate-700">
          {label} {required && <span className="text-red-600">*</span>}
        </label>
        <div className="flex flex-col gap-2 pl-1">
          {options.map((opt) => {
            const optVal = opt.Value ?? opt.Label;
            const checked = strValue === optVal;
            return (
              <label key={optVal} className="inline-flex items-center gap-2.5 cursor-pointer group">
                <input
                  type="radio"
                  name={field.Name}
                  value={optVal}
                  checked={checked}
                  onChange={() => onChange(field.Name, optVal)}
                  className="w-4 h-4 text-[#1976d2] border-slate-400 focus:ring-[#1976d2]"
                />
                <span className="text-sm text-slate-800 group-hover:text-slate-950">{opt.Label}</span>
              </label>
            );
          })}
        </div>
        {field.HelpText && <p className="text-xs text-slate-500">{field.HelpText}</p>}
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    );
  }

  // Checkbox (supports single or multi-option checklist)
  if (type === "checkbox") {
    const options = field.Options || [];
    const currentArr = Array.isArray(rawValue)
      ? rawValue.map(String)
      : strValue
      ? strValue.split(",").map((s) => s.trim()).filter(Boolean)
      : [];

    const toggleOption = (optVal: string) => {
      const exists = currentArr.includes(optVal);
      const nextArr = exists
        ? currentArr.filter((v) => v !== optVal)
        : [...currentArr, optVal];
      // Store as array so CONTAINS / IS / EXISTS all evaluate properly
      onChange(field.Name, nextArr);
    };

    return (
      <div className="space-y-2 py-1">
        {!compact && label.trim() !== "" && (
          <label className="block text-sm font-medium text-slate-700">
            {label} {required && <span className="text-red-600">*</span>}
          </label>
        )}
        <div className="flex flex-col gap-2 pl-1">
          {options.map((opt) => {
            const optVal = opt.Value ?? opt.Label;
            const checked = currentArr.includes(optVal);
            return (
              <label key={optVal} className="inline-flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleOption(optVal)}
                  className="mt-0.5 w-4 h-4 rounded text-[#1976d2] border-slate-400 focus:ring-[#1976d2]"
                />
                <span className="text-sm text-slate-800">{opt.Label}</span>
              </label>
            );
          })}
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    );
  }

  // Dropdown
  if (type === "dropdown") {
    const options = field.Options || [];
    return (
      <div className="space-y-1">
        <div
          className={`relative border rounded bg-white px-3 pt-3.5 pb-2 ${
            error
              ? "border-red-500"
              : "border-slate-400 focus-within:border-[#1976d2] focus-within:ring-1 focus-within:ring-[#1976d2]"
          }`}
        >
          <label className="absolute -top-2.5 left-2.5 bg-white px-1 text-xs text-slate-600">
            {label} {required && <span className="text-red-600">*</span>}
          </label>
          <select
            value={strValue}
            onChange={(e) =>
              onChange(field.Name, e.target.value, Boolean(field.ExternalDataSourceFieldName))
            }
            className="w-full text-sm text-slate-900 bg-transparent outline-none cursor-pointer"
          >
            <option value="">-- Select --</option>
            {options.map((opt) => (
              <option key={opt.Value ?? opt.Label} value={opt.Value ?? opt.Label}>
                {opt.Label}
              </option>
            ))}
          </select>
        </div>
        {field.HelpText && <p className="text-xs text-slate-500">{field.HelpText}</p>}
        {error && <p className="text-xs text-red-600">{error}</p>}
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
      <div className="border border-slate-300 rounded-md p-4 bg-slate-50/70 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-medium text-slate-800">
              {label} {required && <span className="text-red-600">*</span>}
            </div>
            {field.ContractorTypes && field.ContractorTypes.length > 0 && (
              <div className="text-xs text-slate-500">
                Required type: {field.ContractorTypes.join(", ")}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setContractorModalOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-medium cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              {selectedBusiness ? "Change Contractor" : "Select Contractor"}
            </button>
            {selectedBusiness && (
              <button
                type="button"
                onClick={clearContractor}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 text-xs cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Clear
              </button>
            )}
          </div>
        </div>

        {selectedBusiness ? (
          <div className="bg-white border border-emerald-200 rounded p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-slate-500">Business:</span>{" "}
              <strong className="text-slate-800">{selectedBusiness}</strong>
            </div>
            <div>
              <span className="text-slate-500">Contact:</span>{" "}
              <strong className="text-slate-800">{valueToString(values[`${prefix}_CONTACT_NAME`])}</strong>
            </div>
            <div>
              <span className="text-slate-500">License #:</span>{" "}
              <strong className="text-slate-800">{valueToString(values[`${prefix}_PROF_LIC_NUM`]) || "—"}</strong>
            </div>
            <div>
              <span className="text-slate-500">Phone:</span>{" "}
              <strong className="text-slate-800">{valueToString(values[`${prefix}_PHONE`]) || "—"}</strong>
            </div>
          </div>
        ) : (
          <div className="text-xs text-slate-500 italic">
            No contractor selected. {field.AllowNotListedOption ? "Leave empty to test manual-input route." : ""}
          </div>
        )}

        {contractorModalOpen && (
          <div className="bg-white border border-slate-200 rounded-md p-3 space-y-2 shadow-sm">
            <input
              type="text"
              value={contractorQuery}
              onChange={(e) => setContractorQuery(e.target.value)}
              placeholder="Filter mock contractors by business, contact, or license #..."
              className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs outline-none focus:border-[#1976d2]"
            />
            <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
              {filteredContractors.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => applyContractor(c)}
                  className="w-full text-left py-2 px-2 hover:bg-blue-50 rounded flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#1976d2]" />
                      {c.BUSINESS_NAME}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {c.CONTACT_NAME} • Lic: {c.PROF_LIC_NUM} • {c.TYPES.join(", ")}
                    </div>
                  </div>
                  <span className="text-[11px] text-[#1976d2] font-medium">Select</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {error && <p className="text-xs text-red-600">{error}</p>}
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
    const fileVal = rawValue && typeof rawValue === "object" && "name" in rawValue ? (rawValue as UploadedFileMock) : null;
    return (
      <div className="space-y-1.5">
        <div
          className={`border border-dashed rounded-md p-3 bg-white ${
            error ? "border-red-500" : "border-slate-400"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-medium text-slate-800">
                {label} {required && <span className="text-red-600">*</span>}
              </div>
              {field.FileTypes && (
                <div className="text-xs text-slate-500">Allowed: {field.FileTypes}</div>
              )}
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer">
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
            <div className="mt-2 flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded px-2.5 py-1.5 text-xs text-emerald-800">
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" />
                {fileVal.name} ({Math.max(1, Math.round(fileVal.size / 1024))} KB)
              </span>
              <button
                type="button"
                onClick={() => onChange(field.Name, null)}
                className="text-slate-500 hover:text-red-600 cursor-pointer"
              >
                Remove
              </button>
            </div>
          )}
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    );
  }

  // Textarea (or multiline text)
  if (type === "textarea" || field.Multiline) {
    return (
      <div className="space-y-1">
        <div
          className={`relative border rounded bg-white px-3 pt-3.5 pb-2 ${
            error
              ? "border-red-500"
              : "border-slate-400 focus-within:border-[#1976d2] focus-within:ring-1 focus-within:ring-[#1976d2]"
          }`}
        >
          <label className="absolute -top-2.5 left-2.5 bg-white px-1 text-xs text-slate-600">
            {label} {required && <span className="text-red-600">*</span>}
          </label>
          <textarea
            rows={3}
            value={strValue}
            maxLength={field.MaxLength || undefined}
            onChange={(e) =>
              onChange(field.Name, e.target.value, Boolean(field.ExternalDataSourceFieldName))
            }
            className="w-full text-sm text-slate-900 bg-transparent outline-none resize-y"
          />
        </div>
        {field.HelpText && (
          <p className="text-xs text-slate-500 flex items-center gap-1">
            <Info className="w-3 h-3" /> {field.HelpText}
          </p>
        )}
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    );
  }

  // Standard Material-style outlined inputs (text, number, currency, email, phone, date)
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
    <div className="space-y-1">
      <div
        className={`relative border rounded bg-white px-3 ${compact ? "py-1.5" : "pt-3.5 pb-2"} ${
          error
            ? "border-red-500"
            : "border-slate-400 focus-within:border-[#1976d2] focus-within:ring-1 focus-within:ring-[#1976d2]"
        }`}
      >
        {!compact && (
          <label className="absolute -top-2.5 left-2.5 bg-white px-1 text-xs text-slate-600 max-w-[92%] truncate">
            {label} {required && <span className="text-red-600">*</span>}
          </label>
        )}
        <div className="flex items-center gap-1.5">
          {type === "currency" && <span className="text-xs text-slate-500">$</span>}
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
            className="w-full text-sm text-slate-900 bg-transparent outline-none"
          />
        </div>
      </div>
      {field.HelpText && !compact && (
        <p className="text-xs text-slate-500">{field.HelpText}</p>
      )}
      {showQaBadges && (
        <div className="text-[10px] font-mono text-slate-400">
          {field.Name} ({field.Type})
        </div>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
