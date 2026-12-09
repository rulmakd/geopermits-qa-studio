"use client";

import React, { useState } from "react";
import { Download, RotateCcw, Search, Sparkles, Upload } from "lucide-react";
import { valueToString } from "@/lib/geopermits/evaluator";
import { FormValues } from "@/lib/geopermits/types";

interface TestDataPanelProps {
  values: FormValues;
  onChangeValue: (key: string, val: string) => void;
  onBulkChange: (patch: FormValues) => void;
  onAutoFillAll: () => void;
  onResetAll: () => void;
}

export function TestDataPanel({
  values,
  onChangeValue,
  onBulkChange,
  onAutoFillAll,
  onResetAll,
}: TestDataPanelProps) {
  const [query, setQuery] = useState("");
  const [newKey, setNewKey] = useState("");
  const [newVal, setNewVal] = useState("");

  const entries = Object.entries(values).filter(([k]) =>
    !query.trim() ? true : k.toLowerCase().includes(query.toLowerCase())
  );

  const exportTestData = () => {
    const blob = new Blob([JSON.stringify(values, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "geopermits_qa_test_data.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const importTestData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed && typeof parsed === "object") {
          onBulkChange(parsed as FormValues);
        }
      } catch {
        alert("Invalid JSON test data file.");
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter field keys..."
              className="pl-8 pr-3 py-1.5 border border-slate-300 rounded text-xs w-60 outline-none focus:border-[#1976d2]"
            />
          </div>
          <button
            type="button"
            onClick={onAutoFillAll}
            className="px-3 py-1.5 rounded bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> Auto-Fill Sample Data
          </button>
          <button
            type="button"
            onClick={onResetAll}
            className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Clear All
          </button>
        </div>

        <div className="flex items-center gap-2">
          <label className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Import JSON
            <input type="file" accept=".json" className="hidden" onChange={importTestData} />
          </label>
          <button
            type="button"
            onClick={exportTestData}
            className="px-3 py-1.5 rounded bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export Test Data
          </button>
        </div>
      </div>

      {/* Add custom variable */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-600">Set / Override Variable:</span>
        <input
          type="text"
          value={newKey}
          onChange={(e) => setNewKey(e.target.value)}
          placeholder="Field Name or Token (e.g. GisNo)"
          className="border border-slate-300 rounded px-2.5 py-1.5 text-xs font-mono w-56 outline-none focus:border-[#1976d2]"
        />
        <input
          type="text"
          value={newVal}
          onChange={(e) => setNewVal(e.target.value)}
          placeholder="Value"
          className="border border-slate-300 rounded px-2.5 py-1.5 text-xs flex-1 min-w-[160px] outline-none focus:border-[#1976d2]"
        />
        <button
          type="button"
          onClick={() => {
            if (!newKey.trim()) return;
            onChangeValue(newKey.trim(), newVal);
            setNewKey("");
            setNewVal("");
          }}
          className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-900 text-white text-xs font-medium cursor-pointer"
        >
          Apply
        </button>
      </div>

      {/* Live Key-Value Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <table className="w-full text-xs text-left border-collapse">
          <thead className="bg-slate-100 text-slate-600 border-b border-slate-200">
            <tr>
              <th className="py-2 px-3 w-1/3">Variable / Field Key</th>
              <th className="py-2 px-3">Current Value</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {entries.map(([k, v]) => (
              <tr key={k} className="hover:bg-slate-50">
                <td className="py-2 px-3 font-mono text-slate-800">{k}</td>
                <td className="py-1.5 px-3">
                  <input
                    type="text"
                    value={valueToString(v)}
                    onChange={(e) => onChangeValue(k, e.target.value)}
                    className="w-full border border-transparent hover:border-slate-300 focus:border-[#1976d2] rounded px-2 py-1 text-xs bg-transparent focus:bg-white outline-none"
                  />
                </td>
              </tr>
            ))}
            {entries.length === 0 && (
              <tr>
                <td colSpan={2} className="py-8 text-center text-slate-400">
                  No active test variables match your filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
