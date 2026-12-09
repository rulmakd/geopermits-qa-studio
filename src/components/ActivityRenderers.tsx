"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  CreditCard,
  FileText,
  Hash,
  Mail,
  MapPin,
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
    <div className="space-y-5">
      <p className="text-sm text-slate-600">
        {activity.HelpText || "You may search for your parcel by entering any of the following information"}
      </p>

      {/* Tabs matching GeoPermits screenshot */}
      <div className="flex items-center gap-6 border-b border-slate-200">
        {(["SEARCH", "MAP", "MY PARCELS"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setTab(t);
              if (t === "MY PARCELS") setHasSearched(true);
            }}
            className={`pb-2.5 text-xs font-semibold tracking-wide cursor-pointer border-b-2 transition-colors ${
              tab === t
                ? "border-[#1976d2] text-slate-900"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "MAP" ? (
        <div className="border border-slate-200 rounded-md bg-slate-50 p-6 text-center space-y-3">
          <MapPin className="w-8 h-8 text-[#1976d2] mx-auto" />
          <div className="text-sm font-medium text-slate-800">
            Interactive GIS Map Simulator (Offline QA Mode)
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Click any parcel pin below to populate all PARCEL_SEARCH_* external source fields for testing.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            {MOCK_PARCELS.map((p) => (
              <button
                key={p.ParcelID}
                type="button"
                onClick={() => {
                  selectParcel(p);
                  setHasSearched(true);
                }}
                className={`px-3 py-1.5 rounded text-xs font-medium border cursor-pointer ${
                  selectedParcelId === p.ParcelID
                    ? "bg-[#1976d2] text-white border-[#1976d2]"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-blue-50"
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
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="relative flex-1 border border-slate-400 rounded bg-white px-3 pt-3.5 pb-2 focus-within:border-[#1976d2] focus-within:ring-1 focus-within:ring-[#1976d2]">
                  <label className="absolute -top-2.5 left-2.5 bg-white px-1 text-xs text-slate-600">
                    Parcel ID
                  </label>
                  <input
                    type="text"
                    value={parcelIdQuery}
                    onChange={(e) => setParcelIdQuery(e.target.value)}
                    placeholder="e.g. 211-30-0"
                    className="w-full text-sm text-slate-900 outline-none bg-transparent"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleSearch(`Parcel ID: ${parcelIdQuery || "All"}`)}
                  className="px-4 py-2.5 rounded text-xs font-semibold bg-[#1976d2] hover:bg-[#1565c0] text-white cursor-pointer"
                >
                  Search
                </button>
              </div>

              <div className="flex items-center gap-3">
                <div className="relative flex-1 border border-slate-400 rounded bg-white px-3 pt-3.5 pb-2 focus-within:border-[#1976d2] focus-within:ring-1 focus-within:ring-[#1976d2]">
                  <label className="absolute -top-2.5 left-2.5 bg-white px-1 text-xs text-slate-600">
                    Property Owner
                  </label>
                  <input
                    type="text"
                    value={ownerQuery}
                    onChange={(e) => setOwnerQuery(e.target.value)}
                    placeholder="e.g. OMASTA"
                    className="w-full text-sm text-slate-900 outline-none bg-transparent"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleSearch(`Property Owner: ${ownerQuery || "All"}`)}
                  className="px-4 py-2.5 rounded text-xs font-semibold bg-[#1976d2] hover:bg-[#1565c0] text-white cursor-pointer"
                >
                  Search
                </button>
              </div>

              <div className="flex items-center gap-3">
                <div className="relative flex-1 border border-slate-400 rounded bg-white px-3 pt-3.5 pb-2 focus-within:border-[#1976d2] focus-within:ring-1 focus-within:ring-[#1976d2]">
                  <label className="absolute -top-2.5 left-2.5 bg-white px-1 text-xs text-slate-600">
                    Property Address
                  </label>
                  <input
                    type="text"
                    value={addressQuery}
                    onChange={(e) => setAddressQuery(e.target.value)}
                    placeholder="e.g. 123"
                    className="w-full text-sm text-slate-900 outline-none bg-transparent"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleSearch(`Property Address: ${addressQuery || "All"}`)}
                  className="px-4 py-2.5 rounded text-xs font-semibold bg-[#1976d2] hover:bg-[#1565c0] text-white cursor-pointer"
                >
                  Search
                </button>
              </div>
            </div>
          )}

          {(hasSearched || tab === "MY PARCELS") && (
            <div className="space-y-2 pt-2">
              <div className="text-xs text-slate-600">
                Showing results for <strong>{tab === "MY PARCELS" ? "My Parcels" : activeQueryLabel}</strong>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 w-10"></th>
                      <th className="py-2.5 px-3 font-semibold">Parcel ID</th>
                      <th className="py-2.5 px-3 font-semibold">Address</th>
                      <th className="py-2.5 px-3 font-semibold">City</th>
                      <th className="py-2.5 px-3 font-semibold">Owner Name</th>
                      <th className="py-2.5 px-3 font-semibold">Acres</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredParcels.map((p) => {
                      const isSel = selectedParcelId === p.ParcelID;
                      return (
                        <tr
                          key={p.ParcelID}
                          onClick={() => selectParcel(p)}
                          className={`cursor-pointer hover:bg-blue-50/50 ${
                            isSel ? "bg-blue-50/70" : ""
                          }`}
                        >
                          <td className="py-2.5 px-3 text-center">
                            <input
                              type="radio"
                              name="parcelSelection"
                              checked={isSel}
                              onChange={() => selectParcel(p)}
                              className="w-4 h-4 text-[#1976d2]"
                            />
                          </td>
                          <td className="py-2.5 px-3 font-medium text-slate-800">{p.ParcelID}</td>
                          <td className="py-2.5 px-3 text-slate-700">{p.Address}</td>
                          <td className="py-2.5 px-3 text-slate-700">{p.City}</td>
                          <td className="py-2.5 px-3 text-slate-700">{p.OwnerName}</td>
                          <td className="py-2.5 px-3 text-slate-700">{p.Acres}</td>
                        </tr>
                      );
                    })}
                    {filteredParcels.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-4 text-center text-slate-400">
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
  const username = valueToString(values["APPLICANT_USERNAME"]) || DEFAULT_APPLICANT_PROFILE.APPLICANT_USERNAME;

  const setMode = (nextMode: string) => {
    onBulkChange({
      __applyOnBehalfOf: nextMode,
      APPLICANT_FULL_NAME: values["APPLICANT_FULL_NAME"] || DEFAULT_APPLICANT_PROFILE.APPLICANT_FULL_NAME,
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
    <div className="space-y-5">
      <p className="text-sm text-slate-600 leading-relaxed">
        {activity.HelpText ||
          "Please log-in or create an account. This will allow you to check on the status, schedule inspections, and receive your permit online."}
      </p>

      <div className="border border-slate-200 rounded-lg p-5 bg-white shadow-xs space-y-4">
        <div className="text-base font-normal text-slate-800">Apply on behalf of:</div>
        <div className="space-y-3 pl-1">
          {["Existing User", "New User", "Myself"].map((opt) => (
            <label key={opt} className="flex items-center gap-3 cursor-pointer">
              <input
                type="radio"
                name="applyOnBehalfOf"
                checked={mode === opt}
                onChange={() => setMode(opt)}
                className="w-4 h-4 text-[#1976d2]"
              />
              <span className="text-sm text-slate-800">{opt}</span>
            </label>
          ))}
        </div>

        <div className="pt-2 border-t border-slate-100 text-xs text-slate-600 space-y-2">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-600" />
            <span>
              Simulated applicant: <strong>{username}</strong> ({DEFAULT_APPLICANT_PROFILE.APPLICANT_EMAIL_ADDRESS})
            </span>
          </div>
          <div className="text-[11px] text-slate-400">
            Populates APPLICANT_FULL_NAME, APPLICANT_STREET_ADDRESS, APPLICANT_CITY, APPLICANT_STATE, APPLICANT_ZIP,
            APPLICANT_PHONE_NUMBER, and APPLICANT_EMAIL_ADDRESS automatically.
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50 border border-blue-200 rounded-md px-4 py-3">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#1976d2]" />
          <div className="text-xs text-slate-700">
            <strong>{docTitle || activity.ActivityName}</strong>
            {activity.AutoContinue && (
              <span className="ml-2 px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px]">
                AutoContinue: true
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onOpenPdfCenter(activity.ActivityName)}
          className="px-3 py-1.5 rounded bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-medium cursor-pointer"
        >
          Inspect & Download in PDF Center
        </button>
      </div>

      {missingTokens.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded px-3 py-2 text-xs text-amber-800">
          <strong>Unmapped Template Tokens:</strong> {missingTokens.join(", ")}
        </div>
      )}

      <div className="border border-slate-300 rounded bg-white overflow-hidden">
        <iframe
          title={`preview-${activity.ActivityName}`}
          srcDoc={renderedHtml}
          className="w-full h-[460px] bg-white"
        />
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
    (txt || "").replace(/\$\{([^}]+)\}/g, (_, k: string) => valueToString(values[k.trim()]) || `[${k.trim()}]`);

  return (
    <div className="border border-slate-200 rounded-lg bg-white p-5 space-y-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <Mail className="w-4 h-4 text-[#1976d2]" />
        Simulated Notification Email
      </div>
      <div className="grid grid-cols-1 gap-1.5 text-xs bg-slate-50 p-3 rounded border border-slate-200">
        <div>
          <span className="text-slate-500 font-medium">To:</span>{" "}
          <span className="text-slate-800">{interpolate(activity.To) || activity.RoleRecipients?.join(", ") || "Applicant"}</span>
        </div>
        {activity.CC && (
          <div>
            <span className="text-slate-500 font-medium">CC:</span>{" "}
            <span className="text-slate-800">{interpolate(activity.CC)}</span>
          </div>
        )}
        <div>
          <span className="text-slate-500 font-medium">Subject:</span>{" "}
          <strong className="text-slate-900">{interpolate(activity.Subject) || activity.ActivityName}</strong>
        </div>
      </div>
      <div
        className="text-sm text-slate-700 border border-slate-200 rounded p-4 bg-white leading-relaxed"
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
  // Infer decision field from routes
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
    <div className="border border-slate-200 rounded-lg bg-white p-5 space-y-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <ShieldCheck className="w-4 h-4 text-[#1976d2]" />
        Department Sign-off Simulator ({activity.RoleName || activity.ActivityName})
      </div>
      <p className="text-xs text-slate-600">
        Select a simulated sign-off decision to test branching routes for <strong>{decisionField}</strong>:
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {choices.map((c) => (
          <button
            key={c.val}
            type="button"
            onClick={() =>
              onBulkChange({
                [decisionField]: c.val,
                [`${decisionField.replace(/_DECISION$/, "_USER")}`]: "QA Department Reviewer",
              })
            }
            className={`text-left p-3 rounded-md border cursor-pointer transition-colors ${
              current === c.val
                ? "border-[#1976d2] bg-blue-50/70"
                : "border-slate-200 hover:bg-slate-50"
            }`}
          >
            <div className="text-xs font-semibold text-slate-900">{c.label}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">{c.desc}</div>
          </button>
        ))}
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
    const dateStr = `${String(today.getMonth() + 1).padStart(2, "0")}/${String(today.getDate()).padStart(
      2,
      "0"
    )}/${today.getFullYear()}`;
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
    <div className="border border-slate-200 rounded-lg bg-white p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <CreditCard className="w-4 h-4 text-[#1976d2]" />
          Simulated Fee Payment
        </div>
        <span className="text-lg font-bold text-slate-900">${fee.toFixed(2)}</span>
      </div>

      {paid ? (
        <div className="bg-emerald-50 border border-emerald-200 rounded p-3 text-xs text-emerald-800 space-y-1">
          <div className="font-semibold flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" /> Mock Payment Recorded
          </div>
          <div>
            Receipt #: <strong>{valueToString(values["RECEIPT_NUMBER"])}</strong> • Paid Date:{" "}
            <strong>{valueToString(values["PAID_DATE"])}</strong> • Amount:{" "}
            <strong>${valueToString(values["TOTAL_FEES_PAID"])}</strong>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={simulatePayment}
          className="px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
        >
          Simulate Payment (${fee.toFixed(2)}) & Generate Receipt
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
    <div className="border border-slate-200 rounded-lg bg-white p-5 space-y-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <Hash className="w-4 h-4 text-[#1976d2]" />
        Generate Permit / Application Number
      </div>
      <div className="text-xs text-slate-600">
        Prefix: <strong>{prefix}</strong> • StartingNumber: <strong>{start}</strong> • Length:{" "}
        <strong>{len}</strong>
      </div>
      <div className="flex items-center gap-3">
        <input
          type="text"
          value={generated}
          onChange={(e) => onBulkChange({ GENERATED_APPLICATION_NUMBER: e.target.value })}
          className="border border-slate-300 rounded px-3 py-1.5 text-sm font-mono text-slate-900"
        />
        <button
          type="button"
          onClick={() =>
            onBulkChange({
              GENERATED_APPLICATION_NUMBER: `${prefix}-${String(start + Math.floor(Math.random() * 90)).padStart(
                len,
                "0"
              )}`,
            })
          }
          className="px-3 py-1.5 rounded bg-[#1976d2] text-white text-xs font-medium cursor-pointer"
        >
          Generate Number
        </button>
      </div>
    </div>
  );
}

export function CallWorkflowView({ activity }: { activity: WorkflowActivity }) {
  return (
    <div className="border border-slate-200 rounded-lg bg-white p-5 space-y-2">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <Wrench className="w-4 h-4 text-[#1976d2]" />
        Sub-Workflow Call: {activity.TargetWorkflowName || activity.ActivityName}
      </div>
      <p className="text-xs text-slate-600">
        In production GeoPermits, this step launches child inspection workflow{" "}
        <strong>{activity.TargetWorkflowName || activity.ActivityName}</strong>. Click NEXT to simulate completion
        and continue.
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
    <div className="border border-slate-200 rounded-lg bg-white p-6 text-center space-y-4">
      {isDenied ? (
        <XCircle className="w-12 h-12 text-red-500 mx-auto" />
      ) : (
        <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
      )}
      <h3 className="text-lg font-semibold text-slate-900">{activity.ActivityName}</h3>
      <p className="text-xs text-slate-600 max-w-md mx-auto">
        {activity.Description ||
          "You have reached the end of this workflow path in QA simulation mode."}
      </p>
      <div className="flex flex-wrap justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={onOpenPdfCenter}
          className="px-4 py-2 rounded bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-semibold cursor-pointer"
        >
          Preview & Download PDFs
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="px-4 py-2 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
        >
          Restart Application Test
        </button>
      </div>
    </div>
  );
}
