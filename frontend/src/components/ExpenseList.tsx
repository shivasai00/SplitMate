import { useState } from "react";
import { Receipt, Trash2, Loader2, CalendarDays } from "lucide-react";
import { formatINR, getAvatarColor, getInitials, type Expense } from "../api";

interface ExpenseListProps {
  expenses: Expense[];
  onDeleteExpense: (expenseId: number) => Promise<void>;
  isLoading: boolean;
}

function formatDate(iso: string): string {
  const normalized = iso.includes("T") ? iso : iso.replace(" ", "T") + "Z";
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ExpenseList({
  expenses,
  onDeleteExpense,
  isLoading,
}: ExpenseListProps) {
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    try {
      await onDeleteExpense(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
            <Receipt className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Expenses</h2>
            <p className="text-xs text-slate-500">
              {expenses.length} {expenses.length === 1 ? "entry" : "entries"}{" "}
              recorded
            </p>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3 p-5 sm:p-6">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-14 animate-pulse rounded-xl bg-slate-100"
            />
          ))}
        </div>
      ) : expenses.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <Receipt className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-slate-700">
            No expenses yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Log your first shared expense and SplitMate will simplify the debts
            automatically.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {expenses.map((expense) => {
            const isDeleting = deletingId === expense.id;
            return (
              <li
                key={expense.id}
                className="group flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/70 sm:px-6"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ring-1 ${getAvatarColor(
                      expense.paid_by_name
                    )}`}
                    title={expense.paid_by_name}
                  >
                    {getInitials(expense.paid_by_name)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {expense.description}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span>
                        Paid by{" "}
                        <span className="font-medium text-slate-700">
                          {expense.paid_by_name}
                        </span>
                      </span>
                      <span className="text-slate-300">•</span>
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="h-3 w-3 text-slate-400" />
                        {formatDate(expense.created_at)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <span className="text-sm font-bold text-slate-900 tabular-nums sm:text-base">
                    {formatINR(expense.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDelete(expense.id)}
                    disabled={isDeleting}
                    aria-label={`Delete ${expense.description}`}
                    title="Delete expense"
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isDeleting ? (
                      <Loader2 className="h-4 w-4 animate-spin text-rose-500" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
