"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, GitBranch, Play, Search } from "lucide-react";
import { flattenActivityFields } from "@/lib/geopermits/evaluator";
import { WorkflowDefinition } from "@/lib/geopermits/types";
import { Badge, Button, Card, INPUT_FIELD_CLASS, SELECT_FIELD_CLASS } from "./ui/Primitives";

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
      <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#737373] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter activities or roles..."
              className={`pl-8 pr-3 py-1.5 rounded-lg text-xs w-60 ${INPUT_FIELD_CLASS}`}
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className={`rounded-lg px-2.5 py-1.5 text-xs ${SELECT_FIELD_CLASS}`}
          >
            <option value="all">All Types ({activities.length})</option>
            {uniqueTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="text-xs text-slate-500 dark:text-[#A3A3A3] tabular-nums">
          Showing {filtered.length} of {activities.length} activities
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {filtered.map((act, idx) => {
          const isCurrent = act.ActivityName === currentActivityName;
          const fieldCount = flattenActivityFields(act.Fields).length;
          return (
            <Card
              key={`${act.ActivityName}-${idx}`}
              className={`p-4 space-y-3 transition-all hover:shadow-sm ${
                isCurrent
                  ? "border-blue-500 dark:border-white/70 ring-1 ring-blue-200 dark:ring-white/25"
                  : "hover:border-slate-300 dark:hover:border-[#404040]"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-slate-400 dark:text-[#737373]">
                      #{idx + 1}
                    </span>
                    <div className="text-sm font-semibold text-slate-900 dark:text-[#FAFAFA] truncate">
                      {act.ActivityName}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#0A0A0A] border border-transparent dark:border-[#2A2A2A] text-slate-700 dark:text-[#A3A3A3] font-mono text-[10px]">
                      {act.Type || "form"}
                    </span>
                    <Badge tone="blue">
                      {fieldCount} field{fieldCount === 1 ? "" : "s"}
                    </Badge>
                    {act.RoleName && <Badge tone="amber">{act.RoleName}</Badge>}
                    {isCurrent && <Badge tone="emerald">Current Step</Badge>}
                  </div>
                </div>

                <Button
                  variant="primary"
                  size="xs"
                  onClick={() => onJumpToActivity(act.ActivityName)}
                >
                  <Play className="w-3 h-3" /> Test
                </Button>
              </div>

              {(act.Routes?.length || 0) > 0 ? (
                <div className="pt-2.5 border-t border-slate-100 dark:border-[#2A2A2A] space-y-1.5">
                  {act.Routes!.map((r, rIdx) => (
                    <div
                      key={rIdx}
                      className="text-xs text-slate-600 dark:text-[#A3A3A3] flex items-start gap-2"
                    >
                      <GitBranch className="w-3.5 h-3.5 text-slate-400 dark:text-[#737373] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <span className="font-medium text-slate-800 dark:text-[#FAFAFA]">
                          {r.Name}
                        </span>{" "}
                        <ArrowRight className="inline w-3 h-3 text-slate-400 dark:text-[#737373]" />{" "}
                        <span className="text-blue-600 dark:text-white font-medium">
                          {r.ToActivity}
                        </span>
                        {r.Conditions && r.Conditions.length > 0 && (
                          <div className="text-[10px] font-mono text-slate-500 dark:text-[#8A8A8A] mt-0.5">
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
                <div className="pt-2.5 border-t border-slate-100 dark:border-[#2A2A2A] text-[11px] text-slate-400 dark:text-[#737373]">
                  {(act.Type || "").toLowerCase() === "end" || act.AutoSubmit
                    ? "Terminal activity (stops flow)"
                    : "Empty Routes → advances sequentially to next activity"}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
