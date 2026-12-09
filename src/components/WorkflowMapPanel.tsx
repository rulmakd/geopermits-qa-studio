"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, GitBranch, Play, Search } from "lucide-react";
import { flattenActivityFields } from "@/lib/geopermits/evaluator";
import { WorkflowDefinition } from "@/lib/geopermits/types";

interface WorkflowMapPanelProps {
  workflow: WorkflowDefinition;
  currentActivityName: string;
  onJumpToActivity: (activityName: string) => void;
}

export function WorkflowMapPanel({
  workflow,
  currentActivityName,
  onJumpToActivity,
}: WorkflowMapPanelProps) {
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  const activities = workflow.Activities || [];

  const filtered = useMemo(() => {
    return activities.filter((a) => {
      const t = (a.Type || "form").toLowerCase();
      if (typeFilter !== "all" && t !== typeFilter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        if (
          !a.ActivityName.toLowerCase().includes(q) &&
          !(a.RoleName || "").toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [activities, query, typeFilter]);

  const uniqueTypes = useMemo(() => {
    return [...new Set(activities.map((a) => (a.Type || "form").toLowerCase()))];
  }, [activities]);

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
              placeholder="Filter activities or roles..."
              className="pl-8 pr-3 py-1.5 border border-slate-300 rounded text-xs w-60 outline-none focus:border-[#1976d2]"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
          >
            <option value="all">All Types ({activities.length})</option>
            {uniqueTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="text-xs text-slate-500">
          Showing {filtered.length} of {activities.length} activities
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.map((act, idx) => {
          const isCurrent = act.ActivityName === currentActivityName;
          const fieldCount = flattenActivityFields(act.Fields).length;
          return (
            <div
              key={`${act.ActivityName}-${idx}`}
              className={`bg-white border rounded-lg p-4 space-y-2.5 ${
                isCurrent ? "border-[#1976d2] ring-1 ring-[#1976d2]" : "border-slate-200"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{act.ActivityName}</div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px]">
                      {act.Type || "form"}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px]">
                      {fieldCount} field{fieldCount === 1 ? "" : "s"}
                    </span>
                    {act.RoleName && (
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px]">
                        {act.RoleName}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onJumpToActivity(act.ActivityName)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-medium cursor-pointer"
                >
                  <Play className="w-3 h-3" /> Test Step
                </button>
              </div>

              {(act.Routes?.length || 0) > 0 ? (
                <div className="pt-2 border-t border-slate-100 space-y-1">
                  {act.Routes!.map((r, rIdx) => (
                    <div key={rIdx} className="text-xs text-slate-600 flex items-start gap-1.5">
                      <GitBranch className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-medium text-slate-800">{r.Name}</span>{" "}
                        <ArrowRight className="inline w-3 h-3 text-slate-400" />{" "}
                        <span className="text-[#1976d2] font-medium">{r.ToActivity}</span>
                        {r.Conditions && r.Conditions.length > 0 && (
                          <div className="text-[10px] font-mono text-slate-500">
                            {r.Conditions.map(
                              (c) => `${c.Field} ${c.Operator} ${c.Value ?? ""}`
                            ).join(` ${r.LogicalOperator || "AND"} `)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-400">
                  {(act.Type || "").toLowerCase() === "end" || act.AutoSubmit
                    ? "Terminal activity (stops flow)"
                    : "Empty Routes → advances sequentially to next activity"}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
