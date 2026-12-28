"""Pure Greedy Cash-Flow Minimization Algorithm for SplitMate.

Given a group's members and their expenses, this module computes each member's
net balance (total_paid - fair_share) and greedily matches the largest debtor
with the largest creditor using two binary heaps (`heapq`).

Why this reduces total transfers:
---------------------------------
- A naive pairwise approach settles every expense separately or between every
  pair of users, potentially producing up to N * (N - 1) / 2 transfers for N
  people (e.g., 10 transfers for 5 friends).
- Debt simplification collapses all intermediate IOUs into a single net balance
  per person. At every step, matching the biggest debtor against the biggest
  creditor completely settles *at least one* of the two participants (removing
  them from their heap). Therefore, for N participants, the algorithm outputs
  at most **N - 1** transfers — and often even fewer when balances cancel out.

Time & Space Complexity:
------------------------
- Computing total_paid per user:   O(E), where E = number of expenses.
- Building creditor & debtor heaps: O(N log N) (or O(N) via heapify),
  where N = number of members.
- Greedy matching loop: At most N - 1 iterations, each performing up to 2 pops
  and 1 push on heaps of size <= N  ==>  O(N log N).
- Overall Time Complexity:  **O(E + N log N)** (O(N log N) for the solver itself).
- Overall Space Complexity: **O(N)**.
"""

from __future__ import annotations

import heapq
from typing import Any
from urllib.parse import quote

# Floating-point tolerance: balances within 1 paisa (₹0.01) are treated as settled
EPSILON = 0.01


def build_upi_link(to_upi: str | None, to_name: str, amount: float) -> str | None:
    """Build an NPCI-compliant UPI deep link for a settlement transfer.

    Format: upi://pay?pa=<to_upi>&pn=<to_name>&am=<amount>&cu=INR
    Returns None if the recipient has not configured a UPI ID.
    """
    if not to_upi or not to_upi.strip():
        return None
    pa = to_upi.strip()
    pn = quote(to_name.strip(), safe="")
    am = f"{amount:.2f}"
    return f"upi://pay?pa={pa}&pn={pn}&am={am}&cu=INR"


def simplify_debts(
    members: list[dict[str, Any]],
    expenses: list[dict[str, Any]],
) -> dict[str, Any]:
    """Compute member net balances and minimized settlement transfers.

    Args:
        members: List of dicts with keys ``id``, ``name``, and optional ``upi_id``.
        expenses: List of dicts with keys ``paid_by`` (member id) and ``amount``.

    Returns:
        Dictionary containing:
        - ``total_spend`` (float)
        - ``fair_share`` (float)
        - ``max_possible_transfers`` (int)
        - ``balances`` (list of per-member balance dicts)
        - ``settlements`` (list of minimized transfer dicts)
    """
    member_count = len(members)
    if member_count == 0:
        return {
            "total_spend": 0.0,
            "fair_share": 0.0,
            "max_possible_transfers": 0,
            "balances": [],
            "settlements": [],
        }

    # Step 1: Accumulate total paid by each member in O(E)
    paid_by_user: dict[int, float] = {int(m["id"]): 0.0 for m in members}
    total_spend = 0.0
    for exp in expenses:
        payer_id = int(exp["paid_by"])
        amt = float(exp["amount"])
        if payer_id in paid_by_user:
            paid_by_user[payer_id] += amt
        total_spend += amt

    total_spend = round(total_spend, 2)
    fair_share_exact = total_spend / member_count
    fair_share = round(fair_share_exact, 2)

    # Step 2: Calculate net balance = total_paid - fair_share
    # Positive  => creditor (gets money back)
    # Negative  => debtor   (owes money)
    # Python's `heapq` is a min-heap:
    #   - For creditors: push (-balance, ...) to simulate a MAX-heap so heappop()
    #     always returns the member owed the MOST money.
    #   - For debtors:   push (balance, ...)  as a MIN-heap (balance is negative)
    #     so heappop() always returns the member who owes the MOST money.
    creditors: list[tuple[float, int, str, str | None]] = []
    debtors: list[tuple[float, int, str]] = []
    balances: list[dict[str, Any]] = []

    for m in members:
        uid = int(m["id"])
        name = str(m["name"])
        upi_id = m.get("upi_id")
        paid = round(paid_by_user[uid], 2)
        net = round(paid - fair_share_exact, 2)

        # Normalize dust values within ±₹0.01 to 0.00 for clean display
        display_net = 0.0 if abs(net) < EPSILON else net
        balances.append(
            {
                "user_id": uid,
                "name": name,
                "upi_id": upi_id,
                "total_paid": paid,
                "fair_share": fair_share,
                "net_balance": display_net,
            }
        )

        # Push into respective heap (O(log N) per member)
        if net > EPSILON:
            heapq.heappush(creditors, (-net, uid, name, upi_id))
        elif net < -EPSILON:
            heapq.heappush(debtors, (net, uid, name))

    # Step 3: Greedily match largest debtor with largest creditor — O(N log N)
    # Each iteration fully settles at least one participant (either debtor or
    # creditor reaches |balance| < EPSILON), guaranteeing <= N - 1 transfers.
    settlements: list[dict[str, Any]] = []

    while creditors and debtors:
        neg_credit, cred_id, cred_name, cred_upi = heapq.heappop(creditors)
        debt_val, debt_id, debt_name = heapq.heappop(debtors)

        credit_amount = -neg_credit  # > 0
        debt_amount = -debt_val      # > 0

        # Transfer the smaller of the two magnitudes so at least one hits zero
        transfer_amount = round(min(credit_amount, debt_amount), 2)

        if transfer_amount >= EPSILON:
            settlements.append(
                {
                    "from_id": debt_id,
                    "from_name": debt_name,
                    "to_id": cred_id,
                    "to_name": cred_name,
                    "to_upi": cred_upi,
                    "amount": transfer_amount,
                    "upi_link": build_upi_link(cred_upi, cred_name, transfer_amount),
                }
            )

        remaining_credit = round(credit_amount - transfer_amount, 2)
        remaining_debt = round(debt_amount - transfer_amount, 2)

        # Re-insert whichever participant still has a non-trivial balance
        if remaining_credit > EPSILON:
            heapq.heappush(creditors, (-remaining_credit, cred_id, cred_name, cred_upi))
        if remaining_debt > EPSILON:
            heapq.heappush(debtors, (-remaining_debt, debt_id, debt_name))

    # Sort balances: creditors first (largest positive), then settled, then debtors
    balances.sort(key=lambda b: (-b["net_balance"], b["name"].lower()))

    # Maximum pairwise transfers in an unsimplified group of N members
    max_possible = member_count * (member_count - 1) // 2 if total_spend > 0 else 0

    return {
        "total_spend": total_spend,
        "fair_share": fair_share,
        "max_possible_transfers": max_possible,
        "balances": balances,
        "settlements": settlements,
    }
