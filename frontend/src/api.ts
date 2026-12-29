// Typed API client and shared TypeScript interfaces for SplitMate

export const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ||
  (import.meta.env.DEV ? "http://127.0.0.1:8000" : "/api");

function getPinHeader(groupId?: number): Record<string, string> {
  if (!groupId) return {};
  const pin = localStorage.getItem(`splitmate_pin_${groupId}`) || "";
  return pin ? { "X-Group-Code": pin } : {};
}

export interface HealthResponse {
  status: string;
  database: "mysql" | "sqlite" | string;
  version: string;
}

export interface Group {
  id: number;
  name: string;
  created_at: string;
  member_count: number;
  expense_count: number;
  total_spend: number;
}

export interface Member {
  id: number;
  group_id: number;
  name: string;
  upi_id: string | null;
}

export interface Expense {
  id: number;
  group_id: number;
  paid_by: number;
  paid_by_name: string;
  description: string;
  amount: number;
  proof_url?: string | null;
  created_at: string;
}

export interface MemberBalance {
  user_id: number;
  name: string;
  upi_id: string | null;
  total_paid: number;
  fair_share: number;
  net_balance: number;
}

export interface SettlementTransfer {
  from_id: number;
  from_name: string;
  to_id: number;
  to_name: string;
  to_upi: string | null;
  amount: number;
  upi_link: string | null;
}

export interface SettlementSummary {
  group_id: number;
  group_name: string;
  member_count: number;
  expense_count: number;
  total_spend: number;
  fair_share: number;
  max_possible_transfers: number;
  transfers_needed: number;
  balances: MemberBalance[];
  settlements: SettlementTransfer[];
}

export interface SettlementPayment {
  id: number;
  group_id: number;
  from_user_id: number;
  to_user_id: number;
  amount: number;
  proof_url?: string | null;
  status: "pending" | "approved";
  paid_at: string;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") {
        detail = body.detail;
      } else if (Array.isArray(body?.detail) && body.detail[0]?.msg) {
        detail = body.detail[0].msg.replace(/^Value error,\s*/i, "");
      }
    } catch {
      // Ignore JSON parse failure and keep default message
    }
    throw new ApiError(detail, res.status);
  }

  return (await res.json()) as T;
}

export async function uploadProofImage(file: File): Promise<string> {
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined;

  if (!cloudName || !uploadPreset) {
    throw new Error("Cloudinary environment variables are missing.");
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", uploadPreset);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    {
      method: "POST",
      body: formData,
    }
  );

  if (!res.ok) {
    throw new Error("Failed to upload proof image.");
  }

  const data = await res.json();
  return data.secure_url as string;
}

export const api = {
  getHealth: () => request<HealthResponse>("/health"),

  listGroups: () => request<Group[]>("/groups"),
  createGroup: (name: string, accessCode = "") =>
    request<Group>("/groups", {
      method: "POST",
      body: JSON.stringify({ name, access_code: accessCode }),
    }),

  listMembers: (groupId: number) =>
    request<Member[]>(`/groups/${groupId}/members`, {
      headers: getPinHeader(groupId),
    }),
  addMember: (groupId: number, payload: { name: string; upi_id?: string | null }) =>
    request<Member>(`/groups/${groupId}/members`, {
      method: "POST",
      headers: getPinHeader(groupId),
      body: JSON.stringify({
        name: payload.name,
        upi_id: payload.upi_id?.trim() ? payload.upi_id.trim() : null,
      }),
    }),

  listExpenses: (groupId: number) =>
    request<Expense[]>(`/groups/${groupId}/expenses`, {
      headers: getPinHeader(groupId),
    }),
  addExpense: (
    groupId: number,
    payload: {
      paid_by: number;
      description: string;
      amount: number;
      proof_url?: string | null;
    }
  ) =>
    request<Expense>(`/groups/${groupId}/expenses`, {
      method: "POST",
      headers: getPinHeader(groupId),
      body: JSON.stringify(payload),
    }),
  deleteExpense: (expenseId: number, groupId?: number) =>
    request<{ deleted: boolean; id: number }>(`/expenses/${expenseId}`, {
      method: "DELETE",
      headers: getPinHeader(groupId),
    }),

  getSettlements: (groupId: number) =>
    request<SettlementSummary>(`/groups/${groupId}/settlements`, {
      headers: getPinHeader(groupId),
    }),

  listSettlementPayments: (groupId: number) =>
    request<SettlementPayment[]>(`/groups/${groupId}/settlement-payments`, {
      headers: getPinHeader(groupId),
    }),
  markSettlementPaid: (
    groupId: number,
    payload: {
      from_user_id: number;
      to_user_id: number;
      amount: number;
      proof_url?: string | null;
    }
  ) =>
    request<SettlementPayment>(`/groups/${groupId}/settlement-payments`, {
      method: "POST",
      headers: getPinHeader(groupId),
      body: JSON.stringify(payload),
    }),
  approveSettlementPayment: (groupId: number, paymentId: number) =>
    request<SettlementPayment>(
      `/groups/${groupId}/settlement-payments/${paymentId}/approve`,
      {
        method: "PATCH",
        headers: getPinHeader(groupId),
      }
    ),
  rejectSettlementPayment: (groupId: number, paymentId: number) =>
    request<{ deleted: boolean; id: number }>(
      `/groups/${groupId}/settlement-payments/${paymentId}`,
      {
        method: "DELETE",
        headers: getPinHeader(groupId),
      }
    ),
};

// ---------------------------------------------------------------------------
// Display helpers
// ---------------------------------------------------------------------------

export function formatINR(amount: number, alwaysShowDecimals = false): string {
  const safe = Math.abs(amount) < 0.005 ? 0 : amount;
  const hasDecimals = Math.abs(safe % 1) > 0.001;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: alwaysShowDecimals || hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(safe);
}

const AVATAR_PALETTES = [
  "bg-indigo-100 text-indigo-700 ring-indigo-200/70",
  "bg-emerald-100 text-emerald-700 ring-emerald-200/70",
  "bg-amber-100 text-amber-800 ring-amber-200/70",
  "bg-sky-100 text-sky-700 ring-sky-200/70",
  "bg-rose-100 text-rose-700 ring-rose-200/70",
  "bg-violet-100 text-violet-700 ring-violet-200/70",
  "bg-teal-100 text-teal-700 ring-teal-200/70",
];

export function getAvatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
