"use client";

import React, { useMemo } from "react";
import { Check, GitCompare, ShieldCheck, X } from "lucide-react";
import { computeLineDiff, QuickFixProposal } from "@/lib/geopermits/jsonEditorEngine";
import { Badge, Button } from "./ui/Primitives";

interface QuickFixModalProps {
  proposal: QuickFixProposal | null;
  onClose: () => void;
  onApply: (proposal: QuickFixProposal) => void;
}

export function QuickFixModal({ proposal, onClose, onApply }: QuickFixModalProps) {
  const diffLines = useMemo(() => {
    if (!proposal) return [];
    return computeLineDiff(proposal.beforeText, proposal.afterText, 3);
  }, [proposal]);

  if (!proposal) return null;

  const addedCount = diffLines.filter((d) => d.type === "added").length;
  const removedCount = diffLines.filter((d) => d.type === "removed").length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden animate-field-in">
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200/80 text-blue-600 flex items-center justify-center shrink-0">
              <GitCompare className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900 truncate">
                  Quick Fix Preview: {proposal.title}
                </h3>
                <Badge tone="emerald">
                  <ShieldCheck className="w-3 h-3" /> Safe Fix
                </Badge>
              </div>
              <p className="text-xs text-slate-500 truncate">{proposal.description}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Diff Summary Bar */}
        <div className="px-5 py-2 border-b border-slate-100 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-600">
            Review the before-and-after changes below before applying to your working JSON.
          </span>
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
              -{removedCount} removed
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
              +{addedCount} added
            </span>
          </div>
        </div>

        {/* Before & After Diff Viewer */}
        <div className="flex-1 overflow-auto bg-slate-950 text-slate-100 font-mono text-[11px] leading-5 p-3">
          {diffLines.length === 0 ? (
            <div className="py-10 text-center text-slate-400">No textual differences detected.</div>
          ) : (
            <div className="divide-y divide-slate-900/60">
              {diffLines.map((line, idx) => {
                const isRemoved = line.type === "removed";
                const isAdded = line.type === "added";
                return (
                  <div
                    key={idx}
                    className={`flex items-start px-2 py-0.5 whitespace-pre ${
                      isRemoved
                        ? "bg-rose-950/60 text-rose-200"
                        : isAdded
                        ? "bg-emerald-950/60 text-emerald-200"
                        : "text-slate-400"
                    }`}
                  >
                    <span className="w-10 shrink-0 text-right pr-2 select-none text-slate-500">
                      {line.oldLine ?? ""}
                    </span>
                    <span className="w-10 shrink-0 text-right pr-2 select-none text-slate-500">
                      {line.newLine ?? ""}
                    </span>
                    <span className="w-5 shrink-0 select-none font-bold">
                      {isRemoved ? "-" : isAdded ? "+" : " "}
                    </span>
                    <span className="flex-1 overflow-x-auto">{line.text}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">
            Applying creates an undoable step. Your original uploaded JSON remains untouched until you save or export.
          </span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                onApply(proposal);
                onClose();
              }}
            >
              <Check className="w-3.5 h-3.5" /> Apply Fix
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
