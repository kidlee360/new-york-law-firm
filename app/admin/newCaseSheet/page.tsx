"use client";

import { useState, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { AssetTracker } from "@/components/intake/assetTracker";
import { ChildSupportCalculator } from "@/components/intake/childSupportCalculator";
import { MaintenanceCalculator } from "@/components/intake/maintenanceCalculator";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { calculateServiceDeadline, formatDay } from "@/lib/dates";
import { ChildSupportCalculation } from "@/utils/childSupport2026";
import { MaintenanceCalculation } from "@/utils/nyCalculations2026";
import { checkConflicts, createCase, type ConflictMatch } from "./queries";

type ConflictState = { checking: boolean; failed: boolean; matches: ConflictMatch[] };
const NO_CONFLICT: ConflictState = { checking: false, failed: false, matches: [] };

function splitName(name: string) {
  const [first = "", ...rest] = name.trim().split(/\s+/);
  return { first_name: first, last_name: rest.join(" ") };
}

export default function NewCaseSheet() {
  const router = useRouter();
  const [conflicts, setConflicts] = useState<Record<"client" | "spouse", ConflictState>>({ client: NO_CONFLICT, spouse: NO_CONFLICT });
  const [conflictReviewed, setConflictReviewed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const latestCheck = useRef({ client: 0, spouse: 0 });
  const timers = useRef<Partial<Record<"client" | "spouse", ReturnType<typeof setTimeout>>>>({});
  const [dateFiled, setDateFiled] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientAddress1, setClientAddress1] = useState("");
  const [clientAddress2, setClientAddress2] = useState("");
  const [clientCity, setClientCity] = useState("");
  const [clientState, setClientState] = useState("");
  const [clientZip, setClientZip] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [spouseName, setSpouseName] = useState("");
  const [spouseAddress1, setSpouseAddress1] = useState("");
  const [spouseAddress2, setSpouseAddress2] = useState("");
  const [spouseCity, setSpouseCity] = useState("");
  const [spouseState, setSpouseState] = useState("");
  const [spouseZip, setSpouseZip] = useState("");
  const [spousePhone, setSpousePhone] = useState("");
  const [spouseEmail, setSpouseEmail] = useState("");
  const deadlinePreview = calculateServiceDeadline(dateFiled);
  const [selectedGrounds, setSelectedGrounds] = useState("170.7");
  const [assets, setAssets] = useState<any[]>([]);
  const [financials, setFinancials] = useState({
    maintenance: null as MaintenanceCalculation | null,
    childSupport: null as ChildSupportCalculation | null,
    custodialIncome: 0,
    nonCustodialIncome: 0,
    numChildren: 0
  });

  // Stable handlers to prevent infinite re-render loops in estimators
  const handleMaintenanceCalc = useCallback((res: MaintenanceCalculation) => {
    setFinancials(prev => ({ ...prev, maintenance: res }));
  }, []);

  const handleChildSupportCalc = useCallback((
    res: ChildSupportCalculation, 
    cust: number, 
    nonCust: number, 
    count: number
  ) => {
    setFinancials(prev => ({
      ...prev,
      childSupport: res,
      custodialIncome: cust,
      nonCustodialIncome: nonCust,
      numChildren: count
    }));
  }, []);

  const handleNameSearch = (side: "client" | "spouse", name: string) => {
    const update = (state: ConflictState) => setConflicts((prev) => ({ ...prev, [side]: state }));
    const check = ++latestCheck.current[side];
    clearTimeout(timers.current[side]);
    setConflictReviewed(false);
    if (name.trim().length < 2) return update(NO_CONFLICT);

    update({ ...NO_CONFLICT, checking: true });
    timers.current[side] = setTimeout(async () => {
      const result = await checkConflicts(name).catch(() => null);
      if (check !== latestCheck.current[side]) return; // the name has changed since
      update({ checking: false, failed: !result, matches: result ?? [] });
    }, 300);
  };

  const matches = [...conflicts.client.matches, ...conflicts.spouse.matches];
  const hiddenMatches = matches.filter((m) => !m.case_id).length;
  const checking = conflicts.client.checking || conflicts.spouse.checking;
  const checkFailed = conflicts.client.failed || conflicts.spouse.failed;

  const handleSaveCase = async () => {
    const client = splitName(clientName);
    const spouse = splitName(spouseName);
    if (!client.last_name || !spouse.last_name) {
      setSaveError("Enter a first and last name for both the client and the spouse.");
      return;
    }
    setSaving(true);
    setSaveError(null);
    const hasChildren = financials.numChildren > 0;
    const result = await createCase({
      grounds: selectedGrounds,
      date_filed: dateFiled,
      conflict_reviewed: conflictReviewed,
      maintenance_guideline: financials.maintenance?.annual ?? null,
      child_support_guideline: hasChildren ? financials.childSupport?.annual ?? null : null,
      custodial_income: financials.custodialIncome,
      non_custodial_income: financials.nonCustodialIncome,
      children_count: financials.numChildren,
      client: {
        ...client, email: clientEmail, phone: clientPhone, address_line_1: clientAddress1,
        address_line_2: clientAddress2, city: clientCity, state: clientState, zip_code: clientZip,
      },
      spouse: {
        ...spouse, email: spouseEmail, phone: spousePhone, address_line_1: spouseAddress1,
        address_line_2: spouseAddress2, city: spouseCity, state: spouseState, zip_code: spouseZip,
      },
      // Skip the blank row the form starts with.
      assets: assets
        .filter((a) => a.desc.trim() || a.value > 0)
        .map((a) => ({ asset_type: a.type, description: a.desc, estimated_value: a.value })),
    }).catch(() => ({ ok: false as const, message: "The case couldn't be saved. Please try again." }));

    if (!result.ok) {
      setSaveError(result.message);
      setSaving(false);
      return;
    }
    toast.success(`Case ${result.caseNumber} created.`);
    toast.warning("Action required: Automatic Orders", {
      description: "Under NY DRL §236, the plaintiff is bound by the Automatic Orders on filing. Serve the notice on the defendant with the summons.",
      duration: 10000,
    });
    router.push(`/admin/cases/${result.id}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 transition-colors duration-300">
      {/* Header */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-8 py-6 transition-colors">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 mb-1">
              <Link href="/admin/dashboard" className="hover:underline dark:hover:text-slate-200">Dashboard</Link>
              <span>/</span>
              <span className="text-slate-900 dark:text-slate-100">New Case</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Intake: New Matrimonial Matter</h1>
            <p className="text-slate-500 dark:text-slate-400 mt-1">Create a new divorce case file with client and adverse party information.</p>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-8 py-8">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm transition-colors">
          <div className="p-6 space-y-8">
            {/* Section 1: Parties Information */}
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Client Full Name</label>
                  <input
                    className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-3 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="First & Last Name"
                    value={clientName}
                    onChange={(e) => {
                      setClientName(e.target.value);
                      handleNameSearch("client", e.target.value);
                    }}
                  />
                </div>
                <div className="space-y-3">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Adverse Party (Spouse) Name</label>
                  <input
                    className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-3 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="First & Last Name"
                    value={spouseName}
                    onChange={(e) => {
                      setSpouseName(e.target.value);
                      handleNameSearch("spouse", e.target.value);
                    }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Client Email Address</label>
                  <input
                    type="email"
                    className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-3 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="client@example.com"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-3">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Spouse Email Address</label>
                  <input
                    type="email"
                    className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-3 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="spouse@example.com"
                    value={spouseEmail}
                    onChange={(e) => setSpouseEmail(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Client Phone Number</label>
                  <input
                    type="tel"
                    className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-3 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="(555) 555-5555"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                  />
                </div>
                <div className="space-y-3">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Spouse Phone Number</label>
                  <input
                    type="tel"
                    className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-3 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="(555) 555-5555"
                    value={spousePhone}
                    onChange={(e) => setSpousePhone(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Client Address Line 1</label>
                  <input type="text" className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-3 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all" placeholder="Street Address" value={clientAddress1} onChange={(e) => setClientAddress1(e.target.value)} />
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Client Address Line 2 (Optional)</label>
                  <input type="text" className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-3 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all" placeholder="Apt, Suite, etc." value={clientAddress2} onChange={(e) => setClientAddress2(e.target.value)} />
                  <div className="grid grid-cols-3 gap-3">
                    <input type="text" className="col-span-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-3 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all" placeholder="City" value={clientCity} onChange={(e) => setClientCity(e.target.value)} />
                    <input type="text" className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-3 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all" placeholder="State" value={clientState} onChange={(e) => setClientState(e.target.value)} />
                  </div>
                  <input type="text" className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-3 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all" placeholder="Zip Code" value={clientZip} onChange={(e) => setClientZip(e.target.value)} />
                </div>
                <div className="space-y-3">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Spouse Address Line 1</label>
                  <input type="text" className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-3 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all" placeholder="Street Address" value={spouseAddress1} onChange={(e) => setSpouseAddress1(e.target.value)} />
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Spouse Address Line 2 (Optional)</label>
                  <input type="text" className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-3 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all" placeholder="Apt, Suite, etc." value={spouseAddress2} onChange={(e) => setSpouseAddress2(e.target.value)} />
                  <div className="grid grid-cols-3 gap-3">
                    <input type="text" className="col-span-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-3 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all" placeholder="City" value={spouseCity} onChange={(e) => setSpouseCity(e.target.value)} />
                    <input type="text" className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-3 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all" placeholder="State" value={spouseState} onChange={(e) => setSpouseState(e.target.value)} />
                  </div>
                  <input type="text" className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-3 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all" placeholder="Zip Code" value={spouseZip} onChange={(e) => setSpouseZip(e.target.value)} />
                </div>
              </div>

              {checkFailed && (
                <Alert variant="destructive" className="bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>
                    <strong>The conflict check didn&apos;t run.</strong> Edit the name to try again. Don&apos;t treat this as &quot;no conflict&quot;.
                  </AlertDescription>
                </Alert>
              )}
              {matches.length > 0 && (
                <Alert variant="destructive" className="bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>
                    <strong>Possible conflict of interest</strong>
                    <ul className="list-disc pl-5 my-2">
                      {matches.filter((m) => m.case_id).map((m, i) => (
                        <li key={i}>{m.full_name} was the {m.was_client ? "client" : "opposing spouse"} in case {m.case_number}.</li>
                      ))}
                      {hiddenMatches > 0 && (
                        <li>{hiddenMatches} match{hiddenMatches > 1 ? "es" : ""} in cases you aren&apos;t assigned to. Ask an admin to check.</li>
                      )}
                    </ul>
                    <label className="flex items-center gap-2 font-medium">
                      <input type="checkbox" checked={conflictReviewed} onChange={(e) => setConflictReviewed(e.target.checked)} />
                      An attorney has reviewed this and cleared it
                    </label>
                  </AlertDescription>
                </Alert>
              )}
            </div>

            {/* Section 2: Grounds */}
            <div className="space-y-3">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Grounds for Divorce (NY DRL §170)</label>
              <select className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-3 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 transition-all cursor-pointer"
                value={selectedGrounds}
                onChange={(e) => setSelectedGrounds(e.target.value)}
              >
                <option value="170.7">Irretrievable Breakdown (No-fault)</option>
                <option value="170.1">Cruel and Inhuman Treatment</option>
                <option value="170.2">Abandonment (1 Year+)</option>
                <option value="170.3">Imprisonment (3 Years+)</option>
              </select>
            </div>

            {/* Section 3: Date Filed */}
            <div className="space-y-3">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Date Filed (Summons with Notice)</label>
              <input
                type="date"
                className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-3 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                value={dateFiled}
                onChange={(e) => setDateFiled(e.target.value)}
              />
              {deadlinePreview && (
                <div className="p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900 rounded-lg transition-colors">
                  <p className="text-xs text-amber-800 dark:text-amber-400 font-semibold uppercase tracking-wider">
                    CPLR 306-b Deadline
                  </p>
                  <p className="text-lg font-bold text-amber-900 dark:text-amber-300 mt-1">
                    {formatDay(deadlinePreview, 'long')}</p>
                  <p className="text-sm text-amber-700 dark:text-amber-500 mt-1">
                    Service must be completed and affidavit filed by this date.
                  </p>
                </div>
              )}
            </div>

            {/* Section 4: Marital Assets */}
            <div className="space-y-3">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Marital Assets</label>
              <AssetTracker onChange={(data) => setAssets(data)} />
            </div>

            {/* Section 5: Financial Estimators */}
            <div className="space-y-3">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Maintenance Estimator</label>
              <MaintenanceCalculator onCalculate={handleMaintenanceCalc} />
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Child Support Estimator (CSSA)</label>
              <ChildSupportCalculator onCalculate={handleChildSupportCalc} />
            </div>

            {/* Submit Button */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 transition-colors">
              {saveError && <p role="alert" className="mb-3 text-sm text-red-600 dark:text-red-400">{saveError}</p>}
              <button
                disabled={saving || checking || checkFailed || (matches.length > 0 && !conflictReviewed)}
                className="w-full bg-slate-900 dark:bg-blue-600 text-white py-4 rounded-lg font-semibold disabled:bg-slate-300 dark:disabled:bg-slate-800 dark:disabled:text-slate-600 hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors"
                onClick={handleSaveCase}
              >
                {saving ? "Opening..." : "Open Case File"}
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}