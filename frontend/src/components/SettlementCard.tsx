import { useState } from "react";
import {
  ArrowRight,
  Copy,
  Check,
  ExternalLink,
  AlertCircle,
} from "lucide-react";
import {
  formatINR,
  getAvatarColor,
  getInitials,
  type SettlementTransfer,
} from "../api";

interface SettlementCardProps {
  transfer: SettlementTransfer;
  onCopySuccess: (message: string) => void;
  onCopyError: (message: string) => void;
}

export function SettlementCard({
  transfer,
  onCopySuccess,
  onCopyError,
}: SettlementCardProps) {
  const [copied, setCopied] = useState(false);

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
      // Fallback for non-secure contexts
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

  return (
    <div className="group flex flex-col gap-3.5 rounded-xl border border-slate-200/90 bg-slate-50/50 p-4 transition-all hover:border-indigo-200 hover:bg-white hover:shadow-sm sm:flex-row sm:items-center sm:justify-between">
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

      {/* Actions */}
      <div className="flex shrink-0 items-center gap-2">
        {transfer.upi_link ? (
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
              title={`Open UPI app to pay ${formatINR(transfer.amount)} to ${transfer.to_name}`}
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
  );
}
