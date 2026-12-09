"use client";

import React, { useState } from "react";
import { Download, Plus, RotateCcw, Search, Sparkles, Upload } from "lucide-react";
import { valueToString } from "@/lib/geopermits/evaluator";
import { FormValues } from "@/lib/geopermits/types";
import { Button, Card, INPUT_FIELD_CLASS } from "./ui/Primitives";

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
      <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#737373] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter field keys..."
              className={`pl-8 pr-3 py-1.5 rounded-lg text-xs w-60 ${INPUT_FIELD_CLASS}`}
            />
          </div>
          <Button variant="subtle-blue" size="xs" onClick={onAutoFillAll}>
            <Sparkles className="w-3.5 h-3.5" /> Auto-Fill Sample Data
          </Button>
          <Button variant="outline" size="xs" onClick={onResetAll}>
            <RotateCcw className="w-3.5 h-3.5" /> Clear All
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <label className="px-2.5 py-1.5 h-7 rounded-md border border-slate-200 dark:border-[#2A2A2A] hover:border-slate-300 dark:hover:border-[#404040] bg-white dark:bg-[#161616] hover:bg-slate-50 dark:hover:bg-[#1C1C1C] text-slate-700 dark:text-[#FAFAFA] text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-all">
            <Upload className="w-3.5 h-3.5" /> Import JSON
            <input type="file" accept=".json" className="hidden" onChange={importTestData} />
          </label>
          <Button variant="primary" size="xs" onClick={exportTestData}>
            <Download className="w-3.5 h-3.5" /> Export Test Data
          </Button>
        </div>
      </Card>

      {/* Add / Override Variable */}
      <Card className="p-3.5 flex flex-wrap items-center gap-2.5">
        <span className="text-xs font-semibold text-slate-700 dark:text-[#FAFAFA]">
          Set / Override Variable:
        </span>
        <input
          type="text"
          value={newKey}
          onChange={(e) => setNewKey(e.target.value)}
          placeholder="Field Name or Token (e.g. GisNo)"
          className={`rounded-lg px-3 py-1.5 text-xs font-mono w-56 ${INPUT_FIELD_CLASS}`}
        />
        <input
          type="text"
          value={newVal}
          onChange={(e) => setNewVal(e.target.value)}
          placeholder="Value"
          className={`rounded-lg px-3 py-1.5 text-xs flex-1 min-w-[160px] ${INPUT_FIELD_CLASS}`}
        />
        <Button
          variant="secondary"
          size="xs"
          onClick={() => {
            if (!newKey.trim()) return;
            onChangeValue(newKey.trim(), newVal);
            setNewKey("");
            setNewVal("");
          }}
        >
          <Plus className="w-3.5 h-3.5" /> Apply
        </Button>
      </Card>

      {/* Live Key-Value Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-50/90 dark:bg-[#0A0A0A]/70 text-slate-500 dark:text-[#A3A3A3] border-b border-slate-200/80 dark:border-[#2A2A2A] text-[10px] uppercase tracking-wider font-semibold">
              <tr>
                <th className="py-2.5 px-4 w-1/3">Variable / Field Key</th>
                <th className="py-2.5 px-4">Current Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#2A2A2A]">
              {entries.map(([k, v]) => (
                <tr
                  key={k}
                  className="hover:bg-slate-50/70 dark:hover:bg-[#1C1C1C]/50 transition-colors"
                >
                  <td className="py-2 px-4 font-mono text-slate-800 dark:text-[#FAFAFA]">{k}</td>
                  <td className="py-1.5 px-4">
                    <input
                      type="text"
                      value={valueToString(v)}
                      onChange={(e) => onChangeValue(k, e.target.value)}
                      className="w-full border border-transparent hover:border-slate-200 dark:hover:border-[#2A2A2A] focus:border-blue-500 dark:focus:border-white/70 focus:ring-2 focus:ring-blue-500/15 dark:focus:ring-white/15 rounded-md px-2.5 py-1 text-xs text-slate-900 dark:text-[#FAFAFA] bg-transparent focus:bg-white dark:focus:bg-[#1C1C1C] outline-none transition-all"
                    />
                  </td>
                </tr>
              ))}
              {entries.length === 0 && (
                <tr>
                  <td
                    colSpan={2}
                    className="py-10 text-center text-slate-400 dark:text-[#737373]"
                  >
                    No active test variables match your filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
