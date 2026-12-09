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
    <div className="max-w-7xl w-full mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
            Workflow Map
          </h1>
          <p className="text-[14px] text-slate-600 dark:text-zinc-400 mt-0.5">
            Inspect activity order, conditional route branches, and jump directly into any step.
          </p>
        </div>
        <div className="text-[13px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
          Showing {filtered.length} of {activities.length} activities
        </div>
      </div>

      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter activities or roles..."
              className={`pl-9 pr-3 py-2 rounded-lg text-[14px] w-64 ${INPUT_FIELD_CLASS}`}
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className={`rounded-lg px-3 py-2 text-[14px] ${SELECT_FIELD_CLASS}`}
          >
            <option value="all">All Types ({activities.length})</option>
            {uniqueTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((act, idx) => {
          const isCurrent = act.ActivityName === currentActivityName;
          const fieldCount = flattenActivityFields(act.Fields).length;
          return (
            <Card
              key={`${act.ActivityName}-${idx}`}
              className={`p-5 space-y-3.5 transition-all hover:shadow-sm ${
                isCurrent
                  ? "border-blue-500 ring-1 ring-blue-300/70 dark:ring-blue-500/40"
                  : "hover:border-slate-300 dark:hover:border-zinc-700"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-mono text-slate-400 dark:text-zinc-500">
                      #{idx + 1}
                    </span>
                    <h2 className="text-[17px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {act.ActivityName}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 border border-slate-200/70 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 font-mono text-[12px]">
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
                  <Play className="w-3.5 h-3.5" /> Test
                </Button>
              </div>

              {(act.Routes?.length || 0) > 0 ? (
                <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 space-y-2">
                  {act.Routes!.map((r, rIdx) => (
                    <div
                      key={rIdx}
                      className="text-[14px] text-slate-600 dark:text-zinc-300 flex items-start gap-2"
                    >
                      <GitBranch className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900 dark:text-zinc-100">
                          {r.Name}
                        </span>{" "}
                        <ArrowRight className="inline w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />{" "}
                        <span className="text-blue-600 dark:text-blue-400 font-medium">
                          {r.ToActivity}
                        </span>
                        {r.Conditions && r.Conditions.length > 0 && (
                          <div className="text-[12px] font-mono text-slate-500 dark:text-zinc-400 mt-0.5">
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
                <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 text-[13px] text-slate-500 dark:text-zinc-400">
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
