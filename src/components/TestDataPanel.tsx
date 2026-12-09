"use client";

import React, { useState } from "react";
import { Download, MoreHorizontal, Plus, RotateCcw, Search, Sparkles, Upload } from "lucide-react";
import { valueToString } from "@/lib/geopermits/evaluator";
import { FormValues } from "@/lib/geopermits/types";
import { DropdownMenu, DropdownTriggerButton } from "./ui/DropdownMenu";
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
    <div className="max-w-7xl w-full mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
            Test Data &amp; State
          </h1>
          <p className="text-[14px] text-slate-600 dark:text-zinc-400 mt-0.5">
            Inspect, override, import, or export live runtime variables used across forms and PDF templates.
          </p>
        </div>
        <span className="text-[13px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
          {entries.length} variable{entries.length === 1 ? "" : "s"}
        </span>
      </div>

      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter field keys..."
              className={`pl-9 pr-3 py-2 rounded-lg text-[14px] w-64 ${INPUT_FIELD_CLASS}`}
            />
          </div>
          <Button variant="subtle-blue" size="xs" onClick={onAutoFillAll}>
            <Sparkles className="w-4 h-4" /> Auto-Fill Sample Data
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <label className="px-3 h-8 rounded-lg border border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 bg-white dark:bg-zinc-900/90 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-[14px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-all shadow-2xs">
            <Upload className="w-4 h-4" /> Import JSON
            <input type="file" accept=".json" className="hidden" onChange={importTestData} />
          </label>

          <DropdownMenu
            align="right"
            widthClass="w-52"
            sections={[
              {
                items: [
                  {
                    id: "td-clear",
                    label: "Clear All Values",
                    icon: <RotateCcw className="w-4 h-4" />,
                    tone: "danger",
                    onClick: onResetAll,
                  },
                ],
              },
            ]}
            trigger={(open) => (
              <DropdownTriggerButton
                label="More"
                icon={<MoreHorizontal className="w-4 h-4" />}
                open={open}
                variant="outline"
              />
            )}
          />

          <Button variant="primary" size="xs" onClick={exportTestData}>
            <Download className="w-4 h-4" /> Export Test Data
          </Button>
        </div>
      </Card>

      {/* Add / Override Variable */}
      <Card className="p-4 flex flex-wrap items-center gap-3">
        <span className="text-[15px] font-semibold text-slate-800 dark:text-zinc-200">
          Set / Override Variable:
        </span>
        <input
          type="text"
          value={newKey}
          onChange={(e) => setNewKey(e.target.value)}
          placeholder="Field Name or Token (e.g. GisNo)"
          className={`rounded-lg px-3.5 py-2 text-[15px] font-mono w-64 ${INPUT_FIELD_CLASS}`}
        />
        <input
          type="text"
          value={newVal}
          onChange={(e) => setNewVal(e.target.value)}
          placeholder="Value"
          className={`rounded-lg px-3.5 py-2 text-[15px] flex-1 min-w-[180px] ${INPUT_FIELD_CLASS}`}
        />
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            if (!newKey.trim()) return;
            onChangeValue(newKey.trim(), newVal);
            setNewKey("");
            setNewVal("");
          }}
        >
          <Plus className="w-4 h-4" /> Apply
        </Button>
      </Card>

      {/* Live Key-Value Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-[14px] text-left border-collapse">
            <thead className="bg-slate-50/90 dark:bg-zinc-900/70 text-slate-500 dark:text-zinc-400 border-b border-slate-200/80 dark:border-zinc-800 text-[12px] uppercase tracking-wider font-semibold">
              <tr>
                <th className="py-3 px-5 w-1/3">Variable / Field Key</th>
                <th className="py-3 px-5">Current Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {entries.map(([k, v]) => (
                <tr
                  key={k}
                  className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/40 transition-colors"
                >
                  <td className="py-2.5 px-5 font-mono text-[14px] text-slate-800 dark:text-zinc-200">
                    {k}
                  </td>
                  <td className="py-2 px-5">
                    <input
                      type="text"
                      value={valueToString(v)}
                      onChange={(e) => onChangeValue(k, e.target.value)}
                      className="w-full border border-transparent hover:border-slate-200 dark:hover:border-zinc-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 rounded-lg px-3 py-1.5 text-[15px] text-slate-900 dark:text-zinc-100 bg-transparent focus:bg-white dark:focus:bg-zinc-900 outline-none transition-all"
                    />
                  </td>
                </tr>
              ))}
              {entries.length === 0 && (
                <tr>
                  <td
                    colSpan={2}
                    className="py-12 text-center text-[14px] text-slate-400 dark:text-zinc-500"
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
