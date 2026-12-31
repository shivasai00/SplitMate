import { useCallback, useEffect, useState } from "react";
import {
  Wallet,
  Users,
  ArrowRightLeft,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Database,
  Split,
  X,
  Lock,
  UserPlus,
} from "lucide-react";
import {
  api,
  formatINR,
  type Expense,
  type Group,
  type Member,
  type SettlementPayment,
  type SettlementSummary,
} from "./api";
import { GroupSelector } from "./components/GroupSelector";
import { AddExpenseForm } from "./components/AddExpenseForm";
import { ExpenseList } from "./components/ExpenseList";
import { BalanceSummary } from "./components/BalanceSummary";
import { SettlementCard } from "./components/SettlementCard";

interface Toast {
  id: number;
  type: "success" | "error";
  message: string;
}

const PIN_KEY = (groupId: number) => `splitmate_pin_${groupId}`;
const MEMBER_KEY = (groupId: number) => `splitmate_member_${groupId}`;
const MY_GROUPS_KEY = "splitmate_my_groups";

function getMyGroupIds(): number[] {
  try {
    const raw = localStorage.getItem(MY_GROUPS_KEY);
    return raw ? (JSON.parse(raw) as number[]) : [];
  } catch {
    return [];
  }
}

function addMyGroupId(groupId: number) {
  const ids = getMyGroupIds();
  if (!ids.includes(groupId)) {
    localStorage.setItem(MY_GROUPS_KEY, JSON.stringify([...ids, groupId]));
  }
}

export function App() {
  const [dbEngine, setDbEngine] = useState<string | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [currentMemberId, setCurrentMemberId] = useState<number | null>(null);

  const [members, setMembers] = useState<Member[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settlement, setSettlement] = useState<SettlementSummary | null>(null);
  const [settlementPayments, setSettlementPayments] = useState<
    SettlementPayment[]
  >([]);

  const [loadingGroups, setLoadingGroups] = useState(true);
  const [loadingGroupData, setLoadingGroupData] = useState(false);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [lockedGroupId, setLockedGroupId] = useState<number | null>(null);
  const [pinInput, setPinInput] = useState("");
  const [toasts, setToasts] = useState<Toast[]>([]);

  const pushToast = useCallback((type: Toast["type"], message: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const dismissToast = (id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const fetchGroupDetails = useCallback(
    async (groupId: number): Promise<boolean> => {
      setLoadingGroupData(true);
      try {
        const [memberList, expenseList, summary, payments] = await Promise.all([
          api.listMembers(groupId),
          api.listExpenses(groupId),
          api.getSettlements(groupId),
          api.listSettlementPayments(groupId).catch(() => []),
        ]);
        setMembers(memberList);
        const savedId = Number(localStorage.getItem(MEMBER_KEY(groupId)));
        setCurrentMemberId(
          memberList.some((m) => m.id === savedId) ? savedId : null
        );
        setExpenses(expenseList);
        setSettlement(summary);
        setSettlementPayments(payments);
        setLockedGroupId(null);
        setBackendError(null);
        return true;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Failed to load group details.";
        if (msg.toLowerCase().includes("pin") || msg.includes("403")) {
          setLockedGroupId(groupId);
          setMembers([]);
          setCurrentMemberId(null);
          setExpenses([]);
          setSettlement(null);
          setSettlementPayments([]);
          setBackendError(null);
        } else {
          setBackendError(msg);
          pushToast("error", msg);
        }
        return false;
      } finally {
        setLoadingGroupData(false);
      }
    },
    [pushToast]
  );

  const loadGroupsAndHealth = useCallback(
    async (preferredGroupId?: number | null) => {
      setLoadingGroups(true);
      try {
        const [health, groupList] = await Promise.all([
          api.getHealth().catch(() => null),
          api.listGroups(),
        ]);
        if (health) setDbEngine(health.database);
        setGroups(groupList);
        setBackendError(null);

        const targetId =
          preferredGroupId &&
          groupList.some((g) => g.id === preferredGroupId)
            ? preferredGroupId
            : null;
        setSelectedGroupId(targetId);
        if (targetId !== null) {
          await fetchGroupDetails(targetId);
        } else {
          setMembers([]);
          setCurrentMemberId(null);
          setExpenses([]);
          setSettlement(null);
          setSettlementPayments([]);
          setLockedGroupId(null);
        }
      } catch (err) {
        setBackendError(
          err instanceof Error
            ? `Cannot reach SplitMate API: ${err.message}. Make sure the FastAPI backend is running on port 8000.`
            : "Cannot reach SplitMate API."
        );
      } finally {
        setLoadingGroups(false);
      }
    },
    [fetchGroupDetails]
  );

  useEffect(() => {
    loadGroupsAndHealth();
  }, [loadGroupsAndHealth]);

  const refreshActiveGroup = useCallback(
    async (groupId: number) => {
      const [groupList] = await Promise.all([
        api.listGroups(),
        fetchGroupDetails(groupId),
      ]);
      setGroups(groupList);
    },
    [fetchGroupDetails]
  );

  const handleSelectGroup = (groupId: number) => {
    if (groupId === selectedGroupId) return;
    setSelectedGroupId(groupId);
    setPinInput("");
    fetchGroupDetails(groupId);
  };

  const handleUnlockGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lockedGroupId || !pinInput.trim()) return;
    localStorage.setItem(PIN_KEY(lockedGroupId), pinInput.trim());
    const ok = await fetchGroupDetails(lockedGroupId);
    if (ok) {
      addMyGroupId(lockedGroupId);
      pushToast("success", "Group unlocked.");
    } else {
      pushToast("error", "Wrong PIN. Please try again.");
    }
  };

  const handleJoinGroup = async () => {
    const rawId = window.prompt("Enter the Group ID shared with you:");
    if (!rawId) return;
    const groupId = Number(rawId.trim());
    if (!Number.isInteger(groupId) || groupId <= 0) {
      pushToast("error", "Please enter a valid numeric Group ID.");
      return;
    }

    // Always fetch the latest list from the backend first
    let latestGroups = groups;
    try {
      latestGroups = await api.listGroups();
      setGroups(latestGroups);
    } catch {
      pushToast("error", "Could not reach the server to verify the Group ID.");
      return;
    }

    const exists = latestGroups.some((g) => g.id === groupId);
    if (!exists) {
      pushToast("error", `Group #${groupId} not found.`);
      return;
    }

    const pin = window.prompt(
      `Enter the PIN for Group #${groupId} (leave blank if it has no PIN):`
    );
    const cleanPin = pin ? pin.trim() : "";
    if (cleanPin) {
      localStorage.setItem(PIN_KEY(groupId), cleanPin);
    }

    setSelectedGroupId(groupId);
    const ok = await fetchGroupDetails(groupId);
    if (ok) {
      addMyGroupId(groupId);
      pushToast("success", `Joined Group #${groupId}.`);
    } else {
      pushToast("error", "Could not join group. Check the PIN and try again.");
    }
  };

  const handleCreateGroup = async (name: string) => {
    const pin = window.prompt(
      `Optional: Set a PIN / access code for "${name}" (leave blank for no PIN):`
    );
    const accessCode = pin ? pin.trim() : "";
    const created = await api.createGroup(name, accessCode);
    addMyGroupId(created.id);
    if (accessCode) {
      localStorage.setItem(PIN_KEY(created.id), accessCode);
    }
    const updatedGroups = await api.listGroups();
    setGroups(updatedGroups);
    setSelectedGroupId(created.id);
    await fetchGroupDetails(created.id);
    pushToast(
      "success",
      accessCode
        ? `Group "${created.name}" (ID: ${created.id}) created with PIN protection.`
        : `Group "${created.name}" (ID: ${created.id}) created.`
    );
  };

  const handleAddMember = async (payload: {
    name: string;
    upi_id?: string | null;
  }) => {
    if (!selectedGroupId) return;
    const added = await api.addMember(selectedGroupId, payload);
    await refreshActiveGroup(selectedGroupId);
    pushToast("success", `${added.name} added to the group.`);
  };

  const handleAddExpense = async (payload: {
    paid_by: number;
    description: string;
    amount: number;
    proof_url?: string | null;
  }) => {
    if (!selectedGroupId) return;
    const added = await api.addExpense(selectedGroupId, payload);
    await refreshActiveGroup(selectedGroupId);
    pushToast(
      "success",
      `Added "${added.description}" (${formatINR(added.amount)}).`
    );
  };

  const handleDeleteExpense = async (expenseId: number) => {
    if (!selectedGroupId) return;
    try {
      await api.deleteExpense(expenseId, selectedGroupId);
      await refreshActiveGroup(selectedGroupId);
      pushToast("success", "Expense deleted and balances updated.");
    } catch (err) {
      pushToast(
        "error",
        err instanceof Error ? err.message : "Failed to delete expense."
      );
    }
  };

  const handleMarkSettlementPaid = async (payload: {
    from_user_id: number;
    to_user_id: number;
    amount: number;
    proof_url?: string | null;
  }) => {
    if (!selectedGroupId) return;
    await api.markSettlementPaid(selectedGroupId, payload);
    await fetchGroupDetails(selectedGroupId);
    pushToast("success", "Marked as paid — waiting for receiver approval.");
  };

  const handleApproveSettlement = async (paymentId: number) => {
    if (!selectedGroupId) return;
    try {
      await api.approveSettlementPayment(selectedGroupId, paymentId);
      await fetchGroupDetails(selectedGroupId);
      pushToast("success", "Payment approved and marked as settled.");
    } catch (err) {
      pushToast(
        "error",
        err instanceof Error ? err.message : "Failed to approve payment."
      );
    }
  };

  const handleRejectSettlement = async (paymentId: number) => {
    if (!selectedGroupId) return;
    try {
      await api.rejectSettlementPayment(selectedGroupId, paymentId);
      await fetchGroupDetails(selectedGroupId);
      pushToast("success", "Payment rejected and reset to unpaid.");
    } catch (err) {
      pushToast(
        "error",
        err instanceof Error ? err.message : "Failed to reject payment."
      );
    }
  };

  const myGroupIds = getMyGroupIds();
  const visibleGroups = groups.filter((g) => myGroupIds.includes(g.id));
  const activeGroup = groups.find((g) => g.id === selectedGroupId) ?? null;
  const totalSpend = settlement?.total_spend ?? 0;
  const fairShare = settlement?.fair_share ?? 0;
  const transfersNeeded = settlement?.transfers_needed ?? 0;
  const maxPossible = settlement?.max_possible_transfers ?? 0;
  const savedTransfers = Math.max(0, maxPossible - transfersNeeded);

  return (
    <div className="min-h-screen bg-gradient-to-b from-indigo-50/50 via-slate-50 to-slate-50">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-200">
              <Split className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
                SplitMate
              </h1>
              <p className="hidden text-xs font-medium text-slate-500 sm:block">
                Group Expense Splitter • Greedy Debt Simplification • UPI
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {dbEngine && (
              <span
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-600"
                title={`Active backend database engine: ${dbEngine}`}
              >
                <Database className="h-3 w-3 text-indigo-500" />
                {dbEngine}
              </span>
            )}
            <button
              type="button"
              onClick={handleJoinGroup}
              disabled={loadingGroups}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-60"
              title="Join an existing group using Group ID and PIN"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Join Group</span>
            </button>
            <button
              type="button"
              onClick={() => loadGroupsAndHealth(selectedGroupId)}
              disabled={loadingGroups || loadingGroupData}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              title="Refresh data"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  loadingGroups || loadingGroupData ? "animate-spin" : ""
                }`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {/* Group Switcher */}
        <section aria-label="Group selector">
          <GroupSelector
            groups={visibleGroups}
            selectedGroupId={selectedGroupId}
            onSelectGroup={handleSelectGroup}
            onCreateGroup={handleCreateGroup}
            isLoading={loadingGroups}
          />
        </section>

        {/* Backend Connection Banner */}
        {backendError && (
          <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div className="flex-1">
              <p className="font-semibold">Connection Issue</p>
              <p className="mt-0.5 text-xs text-rose-700">{backendError}</p>
            </div>
            <button
              type="button"
              onClick={() => loadGroupsAndHealth(selectedGroupId)}
              className="cursor-pointer rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
            >
              Retry
            </button>
          </div>
        )}

        {/* Locked Group Screen */}
        {lockedGroupId !== null ? (
          <section className="mx-auto max-w-md rounded-2xl border border-indigo-200/80 bg-white p-8 text-center shadow-sm">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2
