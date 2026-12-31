import { useState } from "react";
import {
  ArrowRight,
  Copy,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  AlertCircle,
  ImagePlus,
  Loader2,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  formatINR,
  getAvatarColor,
  getInitials,
  uploadProofImage,
  type SettlementPayment,
  type SettlementTransfer,
} from "../api";

interface SettlementCardProps {
  transfer: SettlementTransfer;
  payment?: SettlementPayment | null;
  currentMemberId?: number | null;
  onMarkPaid: (payload: {
    from_user_id: number;
    to_user_id: number;
    amount: number;
    proof_url?: string | null;
  }) => Promise<void>;
  onApprove: (paymentId: number) => Promise<void>;
  onReject: (paymentId: number) => Promise<void>;
  onCopySuccess: (message: string) => void;
  onCopyError: (message: string) => void;
}

export function SettlementCard({
  transfer,
  payment,
  currentMemberId,
  onMarkPaid,
  onApprove,
  onReject,
  onCopySuccess,
  onCopyError,
}: SettlementCardProps) {
  const [copied, setCopied] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [showProofInput, setShowProofInput] = useState(false);
  const [busy, setBusy] = useState(false);

  const isPayer = currentMemberId === transfer.from_id;
  const isReceiver = currentMemberId === transfer.to_id;

  const handleCopy = async () => {
    if (!transfer.upi_link) return;
    try {
      await navigator.clipboard.writeText(transfer.upi_link);
      setCopied(true);
      onCopySuccess(
        `UPI link copied for ${transfer.to_name} (${formatINR(transfer.amount)})`
      );
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = transfer.upi_link;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
        setCopied(true);
        onCopySuccess(
          `UPI link copied for ${transfer.to_name} (${formatINR(
            transfer.amount
          )})`
        );
        window.setTimeout(() => setCopied(false), 2000);
      } catch {
        onCopyError("Could not copy UPI link to clipboard.");
      }
    }
  };

  const handleConfirmPaid = async () => {
    setBusy(true);
    try {
      let proofUrl: string | null = null;
      if (selectedFile) {
        proofUrl = await uploadProofImage(selectedFile);
      }
      await onMarkPaid({
        from_user_id: transfer.from_id,
        to_user_id: transfer.to_id,
        amount: transfer.amount,
        proof_url: proofUrl,
      });
      setSelectedFile(null);
      setShowProofInput(false);
    } catch (err) {
      onCopyError(
        err instanceof Error ? err.message : "Failed to mark as paid."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async () => {
    if (!payment) return;
    setBusy(true);
    try {
      await onApprove(payment.id);
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (!payment) return;
    setBusy(true);
    try {
      await onReject(payment.id);
    } finally {
      setBusy(false);
    }
  };

  const isApproved = payment?.status === "approved";
  const isPending = payment?.status === "pending";

  return (
    <div
      className={`group flex flex-col gap-3.5 rounded-xl border p-4 transition-all ${
        isApproved
          ? "border-emerald-200 bg-emerald-50/40"
          : isPending
          ? "border-amber-200 bg-amber-50/40"
          : "border-slate-200/90 bg-slate-50/50 hover:border-indigo-200 hover:bg-white hover:shadow-sm"
      }`}
    >
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
        {/* Flow visual: From -> Amount -> To */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ring-1 ${getAvatarColor(
                transfer.from_name
              )}`}
            >
              {getInitials(transfer.from_name)}
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {transfer.from_name}
              </p>
              <p className="text-[11px] font-medium text-rose-600">pays</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1">
            <span className="text-sm font-extrabold text-indigo-700 tabular-nums">
              {formatINR(transfer.amount)}
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-indigo-500" />
          </div>

          <div className="flex items-center gap-2">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ring-1 ${getAvatarColor(
                transfer.to_name
              )}`}
            >
              {getInitials(transfer.to_name)}
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {transfer.to_name}
              </p>
              {transfer.to_upi ? (
                <p className="font-mono text-[11px] text-emerald-700">
                  {transfer.to_upi}
                </p>
              ) : (
                <p className="inline-flex items-center gap-1 text-[11px] text-amber-600">
                  <AlertCircle className="h-3 w-3" />
                  No UPI ID
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Status badge or UPI actions */}
        <div className="flex shrink-0 items-center gap-2">
          {isApproved ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Settled
            </span>
          ) : isPending ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">
              <Clock className="h-3.5 w-3.5" />
              Pending Approval
            </span>
          ) : transfer.upi_link ? (
            <>
              <button
                type="button"
                onClick={handleCopy}
                className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-all sm:flex-initial ${
                  copied
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                    : "border-slate-200 bg-white text-slate-700 shadow-2xs hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                }`}
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy UPI Link
                  </>
                )}
              </button>
              <a
                href={transfer.upi_link}
                title={`Open UPI app to pay ${formatINR(
                  transfer.amount
                )} to ${transfer.to_name}`}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-emerald-700"
              >
                Pay
                <ExternalLink className="h-3 w-3" />
              </a>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-100/70 px-3 py-2 text-xs font-medium text-slate-500">
              UPI ID not added
            </span>
          )}
        </div>
      </div>

      {/* Role-aware 2-Step Settlement Workflow */}
      <div className="border-t border-slate-200/70 pt-3">
        {!payment && (
          <div className="space-y-2.5">
            {isPayer ? (
              !showProofInput ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowProofInput(true)}
                    disabled={busy}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mark Paid
                  </button>
                  <span className="text-[11px] text-slate-500">
                    Optional screenshot proof before submitting
                  </span>
                </div>
              ) : (
                <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                    <ImagePlus className="h-4 w-4 text-indigo-600" />
                    <span>
                      {selectedFile
                        ? selectedFile.name
                        : "Attach payment screenshot (optional)"}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) =>
                        setSelectedFile(e.target.files?.[0] ?? null)
                      }
                    />
                  </label>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmPaid}
                      disabled={busy}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      {busy ? "Submitting..." : "Submit Paid"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowProofInput(false);
                        setSelectedFile(null);
                      }}
                      disabled={busy}
                      className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )
            ) : (
              <p className="text-xs text-slate-500">
                {currentMemberId
                  ? `Waiting for ${transfer.from_name} to mark as paid.`
                  : `Select your name in "Viewing as" above to mark paid or approve.`}
              </p>
            )}
          </div>
        )}

        {isPending && payment && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {payment.proof_url ? (
                <a
                  href={payment.proof_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  View Proof
                </a>
              ) : (
                <span className="text-[11px] text-slate-500">
                  No screenshot attached
                </span>
              )}
            </div>

            {isReceiver ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleApprove}
                  disabled={busy}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Approve Received
                </button>
                <button
                  type="button"
                  onClick={handleReject}
                  disabled={busy}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Reject
                </button>
              </div>
            ) : (
              <span className="text-xs font-medium text-amber-700">
                Waiting for {transfer.to_name} to approve receipt
              </span>
            )}
          </div>
        )}

        {isApproved && payment?.proof_url && (
          <a
            href={payment.proof_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            View Verified Proof
          </a>
        )}
      </div>
    </div>
  );
}
