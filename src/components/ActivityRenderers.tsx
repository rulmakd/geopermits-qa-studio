"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  CreditCard,
  FileText,
  Hash,
  Mail,
  MapPin,
  Search,
  ShieldCheck,
  UserCheck,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  computeEstimatedFee,
  evaluateFormulaOutputs,
  renderMigrationHTML,
  valueToString,
} from "@/lib/geopermits/evaluator";
import { DEFAULT_APPLICANT_PROFILE, MOCK_PARCELS } from "@/lib/geopermits/mockData";
import { FormValues, MockParcel, WorkflowActivity, WorkflowDefinition } from "@/lib/geopermits/types";
import { Badge, Button, INPUT_FIELD_CLASS, SegmentedControl } from "./ui/Primitives";

interface ParcelSearchViewProps {
  activity: WorkflowActivity;
  values: FormValues;
  onBulkChange: (patch: FormValues) => void;
}

export function ParcelSearchView({ activity, values, onBulkChange }: ParcelSearchViewProps) {
  const [tab, setTab] = useState<"SEARCH" | "MAP" | "MY PARCELS">("SEARCH");
  const [parcelIdQuery, setParcelIdQuery] = useState("");
  const [ownerQuery, setOwnerQuery] = useState("");
  const [addressQuery, setAddressQuery] = useState("");
  const [hasSearched, setHasSearched] = useState(Boolean(values["PARCEL_SEARCH_ParcelID"]));
  const [activeQueryLabel, setActiveQueryLabel] = useState("All Mock Parcels");

  const selectedParcelId = valueToString(values["PARCEL_SEARCH_ParcelID"]);

  const filteredParcels = MOCK_PARCELS.filter((p) => {
    if (tab === "MY PARCELS") return p.ParcelID === "211-30-0";
    const idOk = !parcelIdQuery || p.ParcelID.toLowerCase().includes(parcelIdQuery.toLowerCase());
    const ownerOk = !ownerQuery || p.OwnerName.toLowerCase().includes(ownerQuery.toLowerCase());
    const addrOk = !addressQuery || p.Address.toLowerCase().includes(addressQuery.toLowerCase());
    return idOk && ownerOk && addrOk;
  });

  const handleSearch = (label: string) => {
    setActiveQueryLabel(label);
    setHasSearched(true);
  };

  const selectParcel = (parcel: MockParcel) => {
    onBulkChange({
      PARCEL_SEARCH_ParcelID: parcel.ParcelID,
      PARCEL_SEARCH_PARCELID: parcel.ParcelID,
      PARCEL_SEARCH_Address: parcel.Address,
      PARCEL_SEARCH_ADDRESS: parcel.Address,
      PARCEL_SEARCH_City: parcel.City,
      PARCEL_SEARCH_State: parcel.State,
      PARCEL_SEARCH_Zip: parcel.Zip,
      PARCEL_SEARCH_ZIPCODE: parcel.Zip,
      PARCEL_SEARCH_UNITNUMBER: "",
      PARCEL_SEARCH_OwnerName: parcel.OwnerName,
      PARCEL_SEARCH_OwnerAddress: parcel.OwnerAddress,
      PARCEL_SEARCH_OwnerAddr1: parcel.OwnerAddress,
      PARCEL_SEARCH_OwnerCity: parcel.OwnerCity,
      PARCEL_SEARCH_OwnerState: parcel.OwnerState,
      PARCEL_SEARCH_OwnerZip: parcel.OwnerZip,
      PARCEL_SEARCH_OwnerPhone: parcel.OwnerPhone,
      PARCEL_SEARCH_OwnerEmail: parcel.OwnerEmail,
      PARCEL_SEARCH_Acres: parcel.Acres,
      PARCEL_SEARCH_Zoning: parcel.Zoning,
      PARCEL_SEARCH_Map: parcel.Map,
      PARCEL_SEARCH_Block: parcel.Block,
      PARCEL_SEARCH_Lot: parcel.Lot,
      PARCEL_SEARCH_BookPage: parcel.BookPage,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-600 dark:text-[#A3A3A3]">
          {activity.HelpText || "Search for your parcel by ID, owner name, or property address."}
        </p>

        <SegmentedControl
          size="xs"
          value={tab}
          onChange={(t) => {
            setTab(t);
            if (t === "MY PARCELS") setHasSearched(true);
          }}
          options={[
            { value: "SEARCH", label: "Search" },
            { value: "MAP", label: "GIS Map" },
            { value: "MY PARCELS", label: "My Parcels" },
          ]}
        />
      </div>

      {tab === "MAP" ? (
        <div className="border border-slate-200 dark:border-[#2A2A2A] rounded-xl bg-slate-50/70 dark:bg-[#0A0A0A] p-6 text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-white/10 text-blue-600 dark:text-white flex items-center justify-center mx-auto">
            <MapPin className="w-5 h-5" />
          </div>
          <div className="text-sm font-semibold text-slate-800 dark:text-[#FAFAFA]">
            Interactive GIS Map Simulator (Offline QA Mode)
          </div>
          <p className="text-xs text-slate-500 dark:text-[#A3A3A3] max-w-md mx-auto">
            Click any parcel pin below to populate all PARCEL_SEARCH_* external source fields.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {MOCK_PARCELS.map((p) => (
              <button
                key={p.ParcelID}
                type="button"
                onClick={() => {
                  selectParcel(p);
                  setHasSearched(true);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-all ${
                  selectedParcelId === p.ParcelID
                    ? "bg-blue-600 dark:bg-white text-white dark:text-black border-blue-600 dark:border-white shadow-xs"
                    : "bg-white dark:bg-[#1C1C1C] text-slate-700 dark:text-[#FAFAFA] border-slate-200 dark:border-[#2A2A2A] hover:border-blue-300 dark:hover:border-white/60 hover:bg-blue-50/50 dark:hover:bg-white/10"
                }`}
              >
                {p.ParcelID} — {p.Address}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          {tab === "SEARCH" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-600 dark:text-[#A3A3A3]">
                  Parcel ID
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={parcelIdQuery}
                    onChange={(e) => setParcelIdQuery(e.target.value)}
                    placeholder="e.g. 211-30-0"
                    className={`w-full rounded-lg px-3 py-1.5 text-xs ${INPUT_FIELD_CLASS}`}
                  />
                  <Button
                    variant="primary"
                    size="xs"
                    onClick={() => handleSearch(`Parcel ID: ${parcelIdQuery || "All"}`)}
                  >
                    <Search className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-600 dark:text-[#A3A3A3]">
                  Property Owner
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={ownerQuery}
                    onChange={(e) => setOwnerQuery(e.target.value)}
                    placeholder="e.g. OMASTA"
                    className={`w-full rounded-lg px-3 py-1.5 text-xs ${INPUT_FIELD_CLASS}`}
                  />
                  <Button
                    variant="primary"
                    size="xs"
                    onClick={() => handleSearch(`Property Owner: ${ownerQuery || "All"}`)}
                  >
                    <Search className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-600 dark:text-[#A3A3A3]">
                  Property Address
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={addressQuery}
                    onChange={(e) => setAddressQuery(e.target.value)}
                    placeholder="e.g. 123"
                    className={`w-full rounded-lg px-3 py-1.5 text-xs ${INPUT_FIELD_CLASS}`}
                  />
                  <Button
                    variant="primary"
                    size="xs"
                    onClick={() => handleSearch(`Property Address: ${addressQuery || "All"}`)}
                  >
                    <Search className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {(hasSearched || tab === "MY PARCELS") && (
            <div className="space-y-2 pt-1">
              <div className="text-[11px] text-slate-500 dark:text-[#A3A3A3]">
                Showing results for{" "}
                <strong className="text-slate-800 dark:text-[#FAFAFA]">
                  {tab === "MY PARCELS" ? "My Parcels" : activeQueryLabel}
                </strong>
              </div>
              <div className="overflow-x-auto border border-slate-200 dark:border-[#2A2A2A] rounded-xl bg-white dark:bg-[#161616]">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-50/90 dark:bg-[#0A0A0A]/70 text-slate-500 dark:text-[#A3A3A3] border-b border-slate-200 dark:border-[#2A2A2A] text-[10px] uppercase tracking-wider font-semibold">
                    <tr>
                      <th className="py-2.5 px-3 w-10"></th>
                      <th className="py-2.5 px-3">Parcel ID</th>
                      <th className="py-2.5 px-3">Address</th>
                      <th className="py-2.5 px-3">City</th>
                      <th className="py-2.5 px-3">Owner Name</th>
                      <th className="py-2.5 px-3 text-right">Acres</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#2A2A2A]">
                    {filteredParcels.map((p) => {
                      const isSel = selectedParcelId === p.ParcelID;
                      return (
                        <tr
                          key={p.ParcelID}
                          onClick={() => selectParcel(p)}
                          className={`cursor-pointer transition-colors ${
                            isSel
                              ? "bg-blue-50/70 dark:bg-white/10"
                              : "hover:bg-slate-50/80 dark:hover:bg-[#1C1C1C]/60"
                          }`}
                        >
                          <td className="py-2.5 px-3 text-center">
                            <input
                              type="radio"
                              name="parcelSelection"
                              checked={isSel}
                              onChange={() => selectParcel(p)}
                              className="w-4 h-4 text-blue-600 accent-blue-600 dark:accent-white cursor-pointer"
                            />
                          </td>
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 dark:text-[#FAFAFA]">
                            {p.ParcelID}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 dark:text-[#FAFAFA]">
                            {p.Address}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 dark:text-[#A3A3A3]">
                            {p.City}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 dark:text-[#FAFAFA] font-medium">
                            {p.OwnerName}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-slate-600 dark:text-[#A3A3A3]">
                            {p.Acres}
                          </td>
                        </tr>
                      );
                    })}
                    {filteredParcels.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-400 dark:text-[#737373]">
                          No mock parcels matched your search. Clear filters to show all.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

interface RequireUserViewProps {
  activity: WorkflowActivity;
  values: FormValues;
  onBulkChange: (patch: FormValues) => void;
}

export function RequireUserView({ activity, values, onBulkChange }: RequireUserViewProps) {
  const mode = valueToString(values["__applyOnBehalfOf"]) || "Myself";
  const username =
    valueToString(values["APPLICANT_USERNAME"]) || DEFAULT_APPLICANT_PROFILE.APPLICANT_USERNAME;

  const setMode = (nextMode: string) => {
    onBulkChange({
      __applyOnBehalfOf: nextMode,
      APPLICANT_FULL_NAME:
        values["APPLICANT_FULL_NAME"] || DEFAULT_APPLICANT_PROFILE.APPLICANT_FULL_NAME,
      APPLICANT_STREET_ADDRESS:
        values["APPLICANT_STREET_ADDRESS"] || DEFAULT_APPLICANT_PROFILE.APPLICANT_STREET_ADDRESS,
      APPLICANT_CITY: values["APPLICANT_CITY"] || DEFAULT_APPLICANT_PROFILE.APPLICANT_CITY,
      APPLICANT_STATE: values["APPLICANT_STATE"] || DEFAULT_APPLICANT_PROFILE.APPLICANT_STATE,
      APPLICANT_ZIP: values["APPLICANT_ZIP"] || DEFAULT_APPLICANT_PROFILE.APPLICANT_ZIP,
      APPLICANT_PHONE_NUMBER:
        values["APPLICANT_PHONE_NUMBER"] || DEFAULT_APPLICANT_PROFILE.APPLICANT_PHONE_NUMBER,
      APPLICANT_EMAIL_ADDRESS:
        values["APPLICANT_EMAIL_ADDRESS"] || DEFAULT_APPLICANT_PROFILE.APPLICANT_EMAIL_ADDRESS,
      APPLICANT_USERNAME: username,
    });
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-600 dark:text-[#A3A3A3] leading-relaxed">
        {activity.HelpText ||
          "Please log-in or create an account. This will allow you to check on the status, schedule inspections, and receive your permit online."}
      </p>

      <div className="border border-slate-200 dark:border-[#2A2A2A] rounded-xl p-4 bg-slate-50/50 dark:bg-[#0A0A0A] space-y-3.5">
        <div className="text-xs font-semibold text-slate-800 dark:text-[#FAFAFA]">
          Apply on behalf of:
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {["Existing User", "New User", "Myself"].map((opt) => {
            const active = mode === opt;
            return (
              <label
                key={opt}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border cursor-pointer transition-all ${
                  active
                    ? "bg-white dark:bg-white/10 border-blue-500 dark:border-white/70 ring-2 ring-blue-500/15 dark:ring-white/20 text-slate-900 dark:text-[#FAFAFA]"
                    : "bg-white dark:bg-[#1C1C1C] border-slate-200 dark:border-[#2A2A2A] hover:border-slate-300 dark:hover:border-[#404040] text-slate-700 dark:text-[#FAFAFA]"
                }`}
              >
                <input
                  type="radio"
                  name="applyOnBehalfOf"
                  checked={active}
                  onChange={() => setMode(opt)}
                  className="w-4 h-4 text-blue-600 accent-blue-600 dark:accent-white cursor-pointer"
                />
                <span className="text-xs font-medium">{opt}</span>
              </label>
            );
          })}
        </div>

        <div className="pt-2.5 border-t border-slate-200/70 dark:border-[#2A2A2A] text-xs text-slate-600 dark:text-[#A3A3A3] space-y-1.5">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              Simulated applicant:{" "}
              <strong className="text-slate-900 dark:text-[#FAFAFA]">{username}</strong> (
              {DEFAULT_APPLICANT_PROFILE.APPLICANT_EMAIL_ADDRESS})
            </span>
          </div>
          <div className="text-[11px] text-slate-400 dark:text-[#737373]">
            Populates APPLICANT_FULL_NAME, APPLICANT_STREET_ADDRESS, APPLICANT_CITY, APPLICANT_STATE,
            APPLICANT_ZIP, APPLICANT_PHONE_NUMBER, and APPLICANT_EMAIL_ADDRESS automatically.
          </div>
        </div>
      </div>
    </div>
  );
}

export function PrintTemplateInlineView({
  activity,
  workflow,
  values,
  onOpenPdfCenter,
}: {
  activity: WorkflowActivity;
  workflow: WorkflowDefinition;
  values: FormValues;
  onOpenPdfCenter: (activityName: string) => void;
}) {
  const docTitle = activity.DocumentNameFormula
    ? evaluateFormulaOutputs(activity.DocumentNameFormula, values)
    : activity.ActivityName;

  const { renderedHtml, missingTokens } = activity.MigrationHTMLTemplate
    ? renderMigrationHTML(activity.MigrationHTMLTemplate, workflow, values)
    : { renderedHtml: "<p>No MigrationHTMLTemplate defined.</p>", missingTokens: [] };

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50/70 dark:bg-white/5 border border-blue-200/80 dark:border-white/20 rounded-xl px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-blue-100 dark:bg-white/15 text-blue-700 dark:text-white flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          <div className="text-xs text-slate-800 dark:text-[#FAFAFA] flex flex-wrap items-center gap-2">
            <strong className="font-semibold">{docTitle || activity.ActivityName}</strong>
            {activity.AutoContinue && <Badge tone="blue">AutoContinue: true</Badge>}
          </div>
        </div>
        <Button
          variant="primary"
          size="xs"
          onClick={() => onOpenPdfCenter(activity.ActivityName)}
        >
          Inspect &amp; Download in PDF Center
        </Button>
      </div>

      {missingTokens.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 rounded-lg px-3.5 py-2 text-xs text-amber-800 dark:text-amber-300">
          <strong>Unmapped Template Tokens:</strong>{" "}
          <span className="font-mono">{missingTokens.join(", ")}</span>
        </div>
      )}

      {/* Keep actual rendered document page white */}
      <div className="border border-slate-200 dark:border-[#2A2A2A] rounded-xl bg-paper-desk p-3 overflow-hidden shadow-2xs">
        <div className="bg-white rounded shadow-sm overflow-hidden">
          <iframe
            title={`preview-${activity.ActivityName}`}
            srcDoc={renderedHtml}
            className="w-full h-[460px] bg-white border-0"
          />
        </div>
      </div>
    </div>
  );
}

export function EmailActivityView({
  activity,
  values,
}: {
  activity: WorkflowActivity;
  values: FormValues;
}) {
  const interpolate = (txt?: string) =>
    (txt || "").replace(
      /\$\{([^}]+)\}/g,
      (_, k: string) => valueToString(values[k.trim()]) || `[${k.trim()}]`
    );

  return (
    <div className="border border-slate-200 dark:border-[#2A2A2A] rounded-xl bg-white dark:bg-[#161616] p-4 space-y-3">
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-[#FAFAFA]">
        <Mail className="w-4 h-4 text-blue-600 dark:text-white" />
        Simulated Notification Email
      </div>
      <div className="grid grid-cols-1 gap-1.5 text-xs bg-slate-50/80 dark:bg-[#0A0A0A] p-3 rounded-lg border border-slate-200/80 dark:border-[#2A2A2A]">
        <div>
          <span className="text-slate-500 dark:text-[#A3A3A3] font-medium">To:</span>{" "}
          <span className="text-slate-800 dark:text-[#FAFAFA]">
            {interpolate(activity.To) || activity.RoleRecipients?.join(", ") || "Applicant"}
          </span>
        </div>
        {activity.CC && (
          <div>
            <span className="text-slate-500 dark:text-[#A3A3A3] font-medium">CC:</span>{" "}
            <span className="text-slate-800 dark:text-[#FAFAFA]">{interpolate(activity.CC)}</span>
          </div>
        )}
        <div>
          <span className="text-slate-500 dark:text-[#A3A3A3] font-medium">Subject:</span>{" "}
          <strong className="text-slate-900 dark:text-[#FAFAFA]">
            {interpolate(activity.Subject) || activity.ActivityName}
          </strong>
        </div>
      </div>
      <div
        className="text-sm text-slate-700 dark:text-[#FAFAFA] border border-slate-200/80 dark:border-[#2A2A2A] rounded-lg p-4 bg-white dark:bg-[#0A0A0A] leading-relaxed"
        dangerouslySetInnerHTML={{
          __html: interpolate(activity.Body) || "<p><em>No email body specified.</em></p>",
        }}
      />
    </div>
  );
}

export function SignoffActivityView({
  activity,
  values,
  onBulkChange,
}: {
  activity: WorkflowActivity;
  values: FormValues;
  onBulkChange: (patch: FormValues) => void;
}) {
  const decisionField =
    activity.Routes?.[0]?.Conditions?.[0]?.Field ||
    `${activity.ActivityName.replace(/[^A-Za-z0-9]+/g, "_").toUpperCase()}_DECISION`;
  const current = valueToString(values[decisionField]) || "1";

  const choices = [
    { val: "1", label: "Approve (1)", desc: "Routes to Sign-offs Complete / Next Stage" },
    { val: "3", label: "Approve with Conditions (3)", desc: "Passes sign-off with inspector notes" },
    { val: "2", label: "Disapproved / Failed (2)", desc: "Tests Sign-off Failed branch" },
    { val: "5", label: "Hold / Needs Revision (5)", desc: "Tests Disapproved/Hold branch" },
  ];

  return (
    <div className="border border-slate-200 dark:border-[#2A2A2A] rounded-xl bg-white dark:bg-[#161616] p-4 space-y-3.5">
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-[#FAFAFA]">
        <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-white" />
        Department Sign-off Simulator ({activity.RoleName || activity.ActivityName})
      </div>
      <p className="text-xs text-slate-600 dark:text-[#A3A3A3]">
        Select a simulated sign-off decision to test branching routes for{" "}
        <code className="font-mono text-[11px] bg-slate-100 dark:bg-[#1C1C1C] px-1.5 py-0.5 rounded text-slate-800 dark:text-[#FAFAFA]">
          {decisionField}
        </code>
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {choices.map((c) => {
          const active = current === c.val;
          return (
            <button
              key={c.val}
              type="button"
              onClick={() =>
                onBulkChange({
                  [decisionField]: c.val,
                  [`${decisionField.replace(/_DECISION$/, "_USER")}`]: "QA Department Reviewer",
                })
              }
              className={`text-left p-3 rounded-xl border cursor-pointer transition-all ${
                active
                  ? "border-blue-500 dark:border-white/70 bg-blue-50/70 dark:bg-white/10 ring-1 ring-blue-500/20 dark:ring-white/25"
                  : "border-slate-200 dark:border-[#2A2A2A] bg-white dark:bg-[#1C1C1C] hover:border-slate-300 dark:hover:border-[#404040] hover:bg-slate-50/70 dark:hover:bg-[#262626]"
              }`}
            >
              <div className="text-xs font-semibold text-slate-900 dark:text-[#FAFAFA]">
                {c.label}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-[#A3A3A3] mt-0.5">{c.desc}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function PaymentActivityView({
  workflow,
  values,
  onBulkChange,
}: {
  workflow: WorkflowDefinition;
  values: FormValues;
  onBulkChange: (patch: FormValues) => void;
}) {
  const fee = computeEstimatedFee(workflow, values);
  const paid = Boolean(values["RECEIPT_NUMBER"]);

  const simulatePayment = () => {
    const today = new Date();
    const dateStr = `${String(today.getMonth() + 1).padStart(2, "0")}/${String(
      today.getDate()
    ).padStart(2, "0")}/${today.getFullYear()}`;
    onBulkChange({
      TOTAL_FEES_PAID: fee.toFixed(2),
      PAID_AMOUNT: fee.toFixed(2),
      RECEIPT_NUMBER: `RCPT-${Math.floor(100000 + Math.random() * 900000)}`,
      PAID_DATE: dateStr,
      CheckNo: "QA-MOCK-1042",
      TransactionMethod: "Credit Card (QA Mock)",
    });
  };

  return (
    <div className="border border-slate-200 dark:border-[#2A2A2A] rounded-xl bg-white dark:bg-[#161616] p-4 space-y-3.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-[#FAFAFA]">
          <CreditCard className="w-4 h-4 text-blue-600 dark:text-white" />
          Simulated Fee Payment
        </div>
        <span className="text-lg font-bold tabular-nums text-slate-900 dark:text-[#FAFAFA]">
          ${fee.toFixed(2)}
        </span>
      </div>

      {paid ? (
        <div className="bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 rounded-lg p-3 text-xs text-emerald-800 dark:text-emerald-300 space-y-1">
          <div className="font-semibold flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" /> Mock Payment Recorded
          </div>
          <div>
            Receipt #: <strong className="font-mono">{valueToString(values["RECEIPT_NUMBER"])}</strong>{" "}
            · Paid Date: <strong>{valueToString(values["PAID_DATE"])}</strong> · Amount:{" "}
            <strong className="tabular-nums">${valueToString(values["TOTAL_FEES_PAID"])}</strong>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={simulatePayment}
          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer transition-colors shadow-xs"
        >
          Simulate Payment (${fee.toFixed(2)}) &amp; Generate Receipt
        </button>
      )}
    </div>
  );
}

export function GenerateAppNumberView({
  workflow,
  values,
  onBulkChange,
}: {
  workflow: WorkflowDefinition;
  values: FormValues;
  onBulkChange: (patch: FormValues) => void;
}) {
  const prefix = workflow.NumberPrefix || "APP";
  const start = workflow.StartingNumber || 1000;
  const len = workflow.FixedClientApplicationNumberLength || 4;
  const generated =
    valueToString(values["GENERATED_APPLICATION_NUMBER"]) ||
    `${prefix}-${String(start).padStart(len, "0")}`;

  return (
    <div className="border border-slate-200 dark:border-[#2A2A2A] rounded-xl bg-white dark:bg-[#161616] p-4 space-y-3">
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-[#FAFAFA]">
        <Hash className="w-4 h-4 text-blue-600 dark:text-white" />
        Generate Permit / Application Number
      </div>
      <div className="text-xs text-slate-500 dark:text-[#A3A3A3]">
        Prefix: <strong className="text-slate-800 dark:text-[#FAFAFA]">{prefix}</strong> ·
        StartingNumber: <strong className="text-slate-800 dark:text-[#FAFAFA]">{start}</strong> ·
        Length: <strong className="text-slate-800 dark:text-[#FAFAFA]">{len}</strong>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <input
          type="text"
          value={generated}
          onChange={(e) => onBulkChange({ GENERATED_APPLICATION_NUMBER: e.target.value })}
          className={`rounded-lg px-3 py-1.5 text-sm font-mono ${INPUT_FIELD_CLASS}`}
        />
        <Button
          variant="primary"
          size="sm"
          onClick={() =>
            onBulkChange({
              GENERATED_APPLICATION_NUMBER: `${prefix}-${String(
                start + Math.floor(Math.random() * 90)
              ).padStart(len, "0")}`,
            })
          }
        >
          Generate Number
        </Button>
      </div>
    </div>
  );
}

export function CallWorkflowView({ activity }: { activity: WorkflowActivity }) {
  return (
    <div className="border border-slate-200 dark:border-[#2A2A2A] rounded-xl bg-white dark:bg-[#161616] p-4 space-y-2">
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-[#FAFAFA]">
        <Wrench className="w-4 h-4 text-blue-600 dark:text-white" />
        Sub-Workflow Call: {activity.TargetWorkflowName || activity.ActivityName}
      </div>
      <p className="text-xs text-slate-600 dark:text-[#A3A3A3] leading-relaxed">
        In production GeoPermits, this step launches child inspection workflow{" "}
        <strong className="text-slate-800 dark:text-[#FAFAFA]">
          {activity.TargetWorkflowName || activity.ActivityName}
        </strong>
        . Click Next to simulate completion and continue.
      </p>
    </div>
  );
}

export function EndActivityView({
  activity,
  onRestart,
  onOpenPdfCenter,
}: {
  activity: WorkflowActivity;
  onRestart: () => void;
  onOpenPdfCenter: () => void;
}) {
  const isDenied = activity.ActivityName.toLowerCase().includes("denied");
  return (
    <div className="border border-slate-200 dark:border-[#2A2A2A] rounded-xl bg-white dark:bg-[#161616] p-7 text-center space-y-4">
      {isDenied ? (
        <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-500/15 text-rose-500 dark:text-rose-400 flex items-center justify-center mx-auto">
          <XCircle className="w-7 h-7" />
        </div>
      ) : (
        <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-7 h-7" />
        </div>
      )}
      <div className="space-y-1">
        <h3 className="text-base font-semibold text-slate-900 dark:text-[#FAFAFA]">
          {activity.ActivityName}
        </h3>
        <p className="text-xs text-slate-600 dark:text-[#A3A3A3] max-w-md mx-auto leading-relaxed">
          {activity.Description ||
            "You have reached the end of this workflow path in QA simulation mode."}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2.5 pt-1">
        <Button variant="primary" size="md" onClick={onOpenPdfCenter}>
          Preview &amp; Download PDFs
        </Button>
        <Button variant="outline" size="md" onClick={onRestart}>
          Restart Application Test
        </Button>
      </div>
    </div>
  );
}
