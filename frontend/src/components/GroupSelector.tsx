import { useState, type FormEvent } from "react";
import { Plus, Users, X, Loader2, FolderOpen } from "lucide-react";
import { formatINR, type Group } from "../api";

interface GroupSelectorProps {
  groups: Group[];
  selectedGroupId: number | null;
  onSelectGroup: (groupId: number) => void;
  onCreateGroup: (name: string) => Promise<void>;
  isLoading: boolean;
}

export function GroupSelector({
  groups,
  selectedGroupId,
  onSelectGroup,
  onCreateGroup,
  isLoading,
}: GroupSelectorProps) {
  const [showModal, setShowModal] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = groupName.trim();
    if (!trimmed) {
      setError("Please enter a group name (e.g., Goa Trip or Hostel Room 204).");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onCreateGroup(trimmed);
      setGroupName("");
      setShowModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create group.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Groups
        </span>

        {isLoading && groups.length === 0 ? (
          <div className="flex items-center gap-2">
            <div className="h-9 w-32 animate-pulse rounded-full bg-slate-200/80" />
            <div className="h-9 w-28 animate-pulse rounded-full bg-slate-200/60" />
          </div>
        ) : groups.length === 0 ? (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-slate-300 bg-white px-3.5 py-1.5 text-xs text-slate-500">
            <FolderOpen className="h-3.5 w-3.5" />
            No groups yet
          </div>
        ) : (
          groups.map((group) => {
            const isActive = group.id === selectedGroupId;
            return (
              <button
                key={group.id}
                type="button"
                onClick={() => onSelectGroup(group.id)}
                className={`group inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-all duration-150 ${
                  isActive
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-sm shadow-indigo-200"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <span className="truncate max-w-[180px]">{group.name}</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-slate-500 group-hover:bg-slate-200/70"
                  }`}
                >
                  <Users className="h-2.5 w-2.5" />
                  {group.member_count}
                </span>
                {group.total_spend > 0 && (
                  <span
                    className={`hidden text-[11px] font-semibold tabular-nums sm:inline ${
                      isActive ? "text-indigo-100" : "text-slate-400"
                    }`}
                  >
                    {formatINR(group.total_spend)}
                  </span>
                )}
              </button>
            );
          })
        )}

        <button
          type="button"
          onClick={() => {
            setError(null);
            setShowModal(true);
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-dashed border-indigo-300 bg-indigo-50/70 px-3.5 py-1.5 text-sm font-medium text-indigo-700 transition-colors hover:border-indigo-400 hover:bg-indigo-100/80"
        >
          <Plus className="h-3.5 w-3.5" />
          New Group
        </button>
      </div>

      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-group-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) {
              setShowModal(false);
            }
          }}
        >
          <div className="animate-slide-up w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-start justify-between">
              <div>
                <h2
                  id="create-group-title"
                  className="text-lg font-bold text-slate-900"
                >
                  Create a new group
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  Track trip, flat, or hostel expenses together.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                disabled={submitting}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="group-name-input"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500"
                >
                  Group Name
                </label>
                <input
                  id="group-name-input"
                  type="text"
                  autoFocus
                  maxLength={120}
                  value={groupName}
                  onChange={(e) => {
                    setGroupName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="e.g., Goa Trip or Hostel Room 204"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {["Goa Trip", "Hostel Room 204", "Road Trip"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setGroupName(preset)}
                      className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {error && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  disabled={submitting}
                  className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-indigo-200 transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" />
                      Create Group
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
