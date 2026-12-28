import { useEffect, useState, type FormEvent } from "react";
import { PlusCircle, IndianRupee, Loader2, UserPlus } from "lucide-react";
import type { Member } from "../api";

interface AddExpenseFormProps {
  members: Member[];
  onAddExpense: (payload: {
    paid_by: number;
    description: string;
    amount: number;
  }) => Promise<void>;
  disabled?: boolean;
}

export function AddExpenseForm({
  members,
  onAddExpense,
  disabled = false,
}: AddExpenseFormProps) {
  const [paidBy, setPaidBy] = useState<string>("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Keep selected payer synced when members load or group changes
  useEffect(() => {
    if (members.length === 0) {
      setPaidBy("");
    } else if (!members.some((m) => String(m.id) === paidBy)) {
      setPaidBy(String(members[0].id));
    }
  }, [members, paidBy]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (members.length === 0) {
      setError("Add at least one group member before logging an expense.");
      return;
    }

    const payerId = Number(paidBy);
    const trimmedDesc = description.trim();
    const numericAmount = Number(amount);

    if (!payerId || !Number.isInteger(payerId)) {
      setError("Please select who paid for this expense.");
      return;
    }
    if (!trimmedDesc) {
      setError("Please enter a short description (e.g., Cab, Dinner, Wi-Fi).");
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("Please enter a valid amount greater than ₹0.");
      return;
    }
    if (numericAmount > 99999999.99) {
      setError("Amount exceeds the maximum allowed value.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onAddExpense({
        paid_by: payerId,
        description: trimmedDesc,
        amount: Math.round(numericAmount * 100) / 100,
      });
      setDescription("");
      setAmount("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add expense.");
    } finally {
      setSubmitting(false);
    }
  };

  const noMembers = members.length === 0;

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">Add Expense</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Split equally across all {members.length}{" "}
            {members.length === 1 ? "member" : "members"}
          </p>
        </div>
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <PlusCircle className="h-4.5 w-4.5" />
        </div>
      </div>

      {noMembers ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/80 px-4 py-6 text-center">
          <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-400 shadow-2xs ring-1 ring-slate-200">
            <UserPlus className="h-4.5 w-4.5" />
          </div>
          <p className="text-sm font-medium text-slate-700">No members yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Add your friends in the Group Balances section below to start
            splitting expenses.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          <div>
            <label
              htmlFor="expense-payer"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Paid by
            </label>
            <select
              id="expense-payer"
              value={paidBy}
              disabled={disabled || submitting}
              onChange={(e) => {
                setPaidBy(e.target.value);
                if (error) setError(null);
              }}
              className="w-full cursor-pointer rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-sm font-medium text-slate-900 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/10 disabled:opacity-60"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                  {m.upi_id ? ` (${m.upi_id})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="expense-description"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Description
            </label>
            <input
              id="expense-description"
              type="text"
              maxLength={255}
              value={description}
              disabled={disabled || submitting}
              onChange={(e) => {
                setDescription(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g., Dinner at Shack, Airport Cab"
              className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/10 disabled:opacity-60"
            />
          </div>

          <div>
            <label
              htmlFor="expense-amount"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Amount (INR)
            </label>
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                <IndianRupee className="h-4 w-4" />
              </div>
              <input
                id="expense-amount"
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                value={amount}
                disabled={disabled || submitting}
                onChange={(e) => {
                  setAmount(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="0.00"
                className="w-full rounded-xl border border-slate-300 bg-slate-50/50 py-2.5 pl-9 pr-3.5 text-sm font-semibold text-slate-900 tabular-nums placeholder:font-normal placeholder:text-slate-400 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/10 disabled:opacity-60"
              />
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={disabled || submitting}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-200 transition-all hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Adding Expense...
              </>
            ) : (
              <>
                <PlusCircle className="h-4 w-4" />
                Add & Recalculate Split
              </>
            )}
          </button>
        </form>
      )}
    </section>
  );
}
