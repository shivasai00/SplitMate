import { useState, type FormEvent } from "react";
import { Users, UserPlus, Loader2, X, Check } from "lucide-react";
import {
  formatINR,
  getAvatarColor,
  getInitials,
  type MemberBalance,
} from "../api";

interface BalanceSummaryProps {
  balances: MemberBalance[];
  totalSpend: number;
  onAddMember: (payload: {
    name: string;
    upi_id?: string | null;
  }) => Promise<void>;
  isLoading: boolean;
}

export function BalanceSummary({
  balances,
  totalSpend,
  onAddMember,
  isLoading,
}: BalanceSummaryProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState("");
  const [upiId, setUpiId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const maxPaid = Math.max(
    1,
    ...balances.map((b) => Math.max(b.total_paid, b.fair_share))
  );

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedUpi = upiId.trim();

    if (!trimmedName) {
      setError("Please enter the member's name.");
      return;
    }
    if (trimmedUpi && (!trimmedUpi.includes("@") || trimmedUpi.includes(" "))) {
      setError("UPI ID should look like name@okaxis.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onAddMember({
        name: trimmedName,
        upi_id: trimmedUpi || null,
      });
      setName("");
      setUpiId("");
      setShowAddForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add member.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Group Balances
            </h2>
            <p className="text-xs text-slate-500">
              {balances.length}{" "}
              {balances.length === 1 ? "member" : "members"} • paid vs fair share
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setError(null);
            setShowAddForm((prev) => !prev);
          }}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
            showAddForm
              ? "border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
          }`}
        >
          {showAddForm ? (
            <>
              <X className="h-3.5 w-3.5" />
              Close
            </>
          ) : (
            <>
              <UserPlus className="h-3.5 w-3.5" />
              Add Member
            </>
          )}
        </button>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleAdd}
          className="animate-slide-up border-b border-slate-100 bg-indigo-50/40 px-5 py-4 sm:px-6"
          noValidate
        >
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                autoFocus
                maxLength={100}
                value={name}
                disabled={submitting}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Member name (e.g., Arjun)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-3 focus:ring-indigo-500/10"
              />
              <input
                type="text"
                maxLength={120}
                value={upiId}
                disabled={submitting}
                onChange={(e) => {
                  setUpiId(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="UPI ID (optional, e.g., arjun@okaxis)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-3 focus:ring-indigo-500/10"
              />
            </div>

            {error && (
              <p className="text-xs font-medium text-rose-700">{error}</p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Adding...
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Save Member
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="space-y-3 p-5 sm:p-6">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-14 animate-pulse rounded-xl bg-slate-100"
            />
          ))}
        </div>
      ) : balances.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <p className="text-sm font-semibold text-slate-700">
            No members in this group
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Click{" "}
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="cursor-pointer font-semibold text-indigo-600 underline underline-offset-2 hover:text-indigo-700"
            >
              Add Member
            </button>{" "}
            above to add friends with their optional UPI ID.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {balances.map((b) => {
            const isCreditor = b.net_balance > 0.005;
            const isDebtor = b.net_balance < -0.005;
            const paidPct =
              totalSpend > 0
                ? Math.min(100, Math.round((b.total_paid / maxPaid) * 100))
                : 0;

            return (
              <li key={b.user_id} className="px-5 py-3.5 sm:px-6">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ring-1 ${getAvatarColor(
                        b.name
                      )}`}
                    >
                      {getInitials(b.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {b.name}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        Paid{" "}
                        <span className="font-medium text-slate-700 tabular-nums">
                          {formatINR(b.total_paid)}
                        </span>
                        {b.upi_id ? (
                          <span className="ml-1.5 font-mono text-[11px] text-slate-400">
                            • {b.upi_id}
                          </span>
                        ) : (
                          <span className="ml-1.5 text-[11px] text-slate-400">
                            • no UPI ID
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums ${
                      isCreditor
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : isDebtor
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : "border-slate-200 bg-slate-100 text-slate-600"
                    }`}
                  >
                    {isCreditor
                      ? `Gets back ${formatINR(b.net_balance)}`
                      : isDebtor
                      ? `Owes ${formatINR(Math.abs(b.net_balance))}`
                      : "Settled"}
                  </span>
                </div>

                {totalSpend > 0 && (
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isCreditor
                          ? "bg-emerald-500"
                          : isDebtor
                          ? "bg-rose-400"
                          : "bg-slate-400"
                      }`}
                      style={{ width: `${paidPct}%` }}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
