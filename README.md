# SplitMate — Group Trip & Hostel Expense Splitter

**SplitMate** is a full-stack web application that tracks shared group expenses, computes fair equal splits, minimizes the number of settlement transfers using a **Greedy Dual-Heap Debt-Simplification Algorithm**, and generates ready-to-use **UPI payment deep links** (`upi://pay?...`).

It runs out of the box on **SQLite** if MySQL isn't configured, and switches seamlessly to **MySQL** the moment `.env` credentials are provided.

---

## Table of Contents
1. [Problem Statement](#problem-statement)
2. [Architecture](#architecture)
3. [Database Schema](#database-schema)
4. [Greedy Debt-Simplification Algorithm (`simplify_debts`)](#greedy-debt-simplification-algorithm-simplify_debts)
5. [REST API Reference](#rest-api-reference)
6. [Quick Start (Local Development)](#quick-start-local-development)
7. [Pre-Loaded Demo Data](#pre-loaded-demo-data)
8. [Project Structure](#project-structure)

---

## Problem Statement

On a group trip or in a shared hostel room, everyone pays for different things (cab, food, hotel, Wi-Fi, groceries). Settling bills **pairwise** creates an unnecessary tangle of transfers — for $N$ friends, naive pairwise settlement can require up to:

$$\frac{N(N - 1)}{2} \text{ transfers}$$

**SplitMate** solves this by:
1. Computing each member's single **net balance** (`total_paid - fair_share`).
2. Running a **greedy cash-flow minimization algorithm** that reduces the total transfers to **at most $N - 1$**.
3. Producing one-click **UPI deep links** (`upi://pay?pa=<upi>&pn=<name>&am=<amount>&cu=INR`) with instant copy feedback.

---

## Architecture

```
┌──────────────────────────────┐        HTTP / JSON         ┌──────────────────────────────┐
│     React + TypeScript       │ ◄────────────────────────► │       FastAPI Backend        │
│   Vite + Tailwind CSS v4     │     http://127.0.0.1:8000  │   Pydantic v2 + Uvicorn      │
│   Lucide Icons Dashboard     │                            │                              │
└──────────────────────────────┘                            │  ┌────────────────────────┐  │
                                                            │  │  algorithm.py          │  │
                                                            │  │  Dual-Heap Greedy      │  │
                                                            │  │  simplify_debts()      │  │
                                                            │  └────────────────────────┘  │
                                                            │              │               │
                                                            │  ┌───────────▼────────────┐  │
                                                            │  │  database.py           │  │
                                                            │  │  MySQL (PyMySQL)       │  │
                                                            │  │  ↳ Auto SQLite fallback│  │
                                                            │  └────────────────────────┘  │
                                                            └──────────────────────────────┘
```

- **Decoupled pure solver:** `backend/algorithm.py` has zero database or framework dependencies, making it trivial to unit-test and reason about in interviews.
- **Zero-crash database initialization:** At startup, `database.py` attempts to connect to MySQL (using `MYSQL_*` env vars from `.env`). If unconfigured or unreachable, it logs a clear warning and falls back to a local SQLite database (`backend/splitmate.db`) with identical schema and foreign-key enforcement (`PRAGMA foreign_keys = ON`).

---

## Database Schema

Identical relational schema across MySQL and SQLite with cascading deletes:

| Table | Columns | Notes |
| --- | --- | --- |
| `groups_tbl` | `id` (PK), `name`, `created_at` | Represents a trip, flat, or hostel room |
| `users` | `id` (PK), `group_id` (FK → `groups_tbl.id`), `name`, `upi_id` (NULLABLE) | Members scoped to a group |
| `expenses` | `id` (PK), `group_id` (FK → `groups_tbl.id`), `paid_by` (FK → `users.id`), `description`, `amount` (`DECIMAL(10,2)`), `created_at` | Shared expenses split equally across the group |

---

## Greedy Debt-Simplification Algorithm (`simplify_debts`)

Located in [`backend/algorithm.py`](backend/algorithm.py).

### How It Works
1. **Accumulate spend (`O(E)`):** Sum all expenses paid by each member (`total_paid`) and compute the group's equal `fair_share = total_spend / N`.
2. **Partition into two heaps (`O(N log N)`):**
   - For each member, calculate `net_balance = total_paid - fair_share`.
   - **Creditors (`net_balance > ₹0.01`):** Pushed to a **max-heap** (negated values in Python's `heapq`) so the top element is always the person owed the **most** money.
   - **Debtors (`net_balance < -₹0.01`):** Pushed to a **min-heap** (negative balances in Python's `heapq`) so the top element is always the person who owes the **most** money.
3. **Greedy matching loop (`O(N log N)`):**
   - Pop the largest creditor and largest debtor.
   - Transfer `amount = min(credit_amount, debt_amount)`.
   - Record `{ from_name, to_name, to_upi, amount, upi_link }`.
   - Re-insert whichever participant still has a remaining balance exceeding `₹0.01`.
   - Stop when either heap is empty.

### Why It Minimizes Transfers
Every iteration completely settles **at least one** participant (reducing their remaining balance to `0`), removing them permanently from the heaps. Therefore:
- **Maximum transfers:** $N - 1$ (versus up to $N(N - 1)/2$ pairwise).
- **Exact optimality note:** The general problem of finding the absolute minimum number of transactions when subsets cancel out exactly (e.g., two disjoint zero-sum sub-groups) is **NP-complete** (reducible from Subset Sum). The greedy dual-heap strategy is the industry-standard `O(N log N)` approximation that guarantees $\le N - 1$ transfers and handles large groups instantaneously.

### Complexity Summary
| Metric | Complexity |
| --- | --- |
| Expense aggregation | $O(E)$ |
| Heap construction & matching | $O(N \log N)$ |
| **Total Time** | **$O(E + N \log N)$** |
| **Total Space** | **$O(N)$** |

### Worked Example (Seeded "Weekend Trip")
- **Members:** Shiva, Rahul, Kiran ($N = 3$)
- **Expenses:** Cab ₹600 (Shiva), Food ₹900 (Rahul), Hotel Room ₹1,500 (Kiran)
- **Total Spend:** ₹3,000 → **Fair Share:** ₹1,000/person
- **Net Balances:** Kiran `+₹500` (creditor heap), Shiva `-₹400` & Rahul `-₹100` (debtor heap)
- **Transfers produced:**
  1. **Shiva → Kiran:** ₹400.00 (`upi://pay?pa=kiran@okicici&pn=Kiran&am=400.00&cu=INR`)
  2. **Rahul → Kiran:** ₹100.00 (`upi://pay?pa=kiran@okicici&pn=Kiran&am=100.00&cu=INR`)

---

## REST API Reference

Interactive Swagger docs are available at **`http://127.0.0.1:8000/docs`**.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Service status and active DB engine (`mysql` or `sqlite`) |
| `GET` | `/groups` | List all groups with member/expense counts and total spend |
| `POST` | `/groups` | Create a new group |
| `GET` | `/groups/{group_id}/members` | List members in a group |
| `POST` | `/groups/{group_id}/members` | Add a member (name + optional UPI ID) |
| `GET` | `/groups/{group_id}/expenses` | List all expenses for a group |
| `POST` | `/groups/{group_id}/expenses` | Add a new expense (`paid_by`, `description`, `amount`) |
| `DELETE` | `/expenses/{expense_id}` | Delete an expense |
| `GET` | `/groups/{group_id}/settlements` | Return balances, total spend, fair share, and minimized transfers |

---

## Quick Start (Local Development)

### 1. Backend Setup (FastAPI + Python 3.12)

```bash
cd backend
python -m venv .venv

# Windows (PowerShell)
.\.venv\Scripts\Activate.ps1
# macOS / Linux
# source .venv/bin/activate

pip install -r requirements.txt
```

**Optional MySQL Setup:** Copy `.env.example` to `.env` and fill in your credentials. Skip this step to run immediately on the automatic SQLite fallback.

```bash
copy .env.example .env   # macOS/Linux: cp .env.example .env
```

Start the API server:

```bash
uvicorn main:app --reload --port 8000
```

Visit `http://127.0.0.1:8000/docs` to explore the interactive API documentation.

### 2. Frontend Setup (React + TypeScript + Vite)

In a new terminal:

```bash
cd frontend
npm install
npm run dev
```

Open **`http://localhost:5173`** in your browser.

> To point the frontend at a different API URL, set `VITE_API_URL` in `frontend/.env` (defaults to `http://127.0.0.1:8000`).

---

## Pre-Loaded Demo Data

On first launch (when `groups_tbl` is empty), SplitMate automatically seeds:
- **Group:** `Weekend Trip`
- **Members:** Shiva (`shiva@okaxis`), Rahul (`rahul@okhdfcbank`), Kiran (`kiran@okicici`)
- **Expenses:**
  - Cab — **₹600** (paid by Shiva)
  - Food — **₹900** (paid by Rahul)
  - Hotel Room — **₹1,500** (paid by Kiran)

This immediately showcases **Total = ₹3,000**, **Fair Share = ₹1,000**, and **2 simplified UPI transfers**.

---

## Project Structure

```text
SplitMate/
├── backend/
│   ├── main.py            # FastAPI app, CORS, REST endpoints
│   ├── database.py        # MySQL (PyMySQL) + automatic SQLite fallback & seeding
│   ├── algorithm.py       # Pure O(N log N) dual-heap simplify_debts() + UPI link builder
│   ├── schemas.py         # Pydantic v2 request/response models & validation
│   ├── requirements.txt   # Python dependencies
│   └── .env.example       # MySQL & CORS environment template
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts
│   └── src/
│       ├── main.tsx
│       ├── index.css
│       ├── api.ts         # Typed API client & INR formatting helpers
│       ├── App.tsx        # Main dashboard, metrics, settlements, toast notifications
│       └── components/
│           ├── GroupSelector.tsx
│           ├── AddExpenseForm.tsx
│           ├── ExpenseList.tsx
│           ├── BalanceSummary.tsx
│           └── SettlementCard.tsx
└── README.md
```
