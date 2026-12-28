"""FastAPI application entry point for SplitMate."""

from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware

from algorithm import simplify_debts
from database import (
    execute_delete,
    execute_fetchall,
    execute_fetchone,
    execute_insert,
    get_db,
    get_engine,
    hash_code,
    init_db,
    placeholder,
)
from schemas import (
    ExpenseCreate,
    ExpenseResponse,
    GroupCreate,
    GroupResponse,
    HealthResponse,
    MemberCreate,
    MemberResponse,
    SettlementSummary,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
)
logger = logging.getLogger("splitmate.api")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    engine = init_db()
    logger.info("API ready (active database engine: %s)", engine)
    yield


app = FastAPI(
    root_path="/api",
    title="SplitMate API",
    description=(
        "Group Trip & Hostel Expense Splitter with a Greedy Debt-Simplification "
        "Algorithm (O(N log N) dual-heap cash-flow minimization) and UPI deep links."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

# Configure CORS for local Vite dev server & optional custom origins
raw_origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000",
)
allowed_origins = [o.strip() for o in raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _ensure_group_exists(conn: Any, engine: str, group_id: int) -> dict[str, Any]:
    p = placeholder()
    group = execute_fetchone(
        conn,
        engine,
        f"SELECT id, name, access_code, created_at FROM groups_tbl WHERE id = {p}",
        (group_id,),
    )
    if not group:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Group with id {group_id} not found.",
        )
    return group


def _verify_group_access(group: dict[str, Any], x_group_code: str | None) -> None:
    """Block access with 403 if the group has a PIN and the header doesn't match."""
    stored_hash = group.get("access_code")
    if not stored_hash:
        return  # Group has no PIN set (backwards compatible with existing groups)
    if not x_group_code or hash_code(x_group_code) != stored_hash:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid or missing group PIN.",
        )


# ---------------------------------------------------------------------------
# Health Check
# ---------------------------------------------------------------------------

@app.get("/health", response_model=HealthResponse, tags=["System"])
def health_check() -> HealthResponse:
    """Return service status and active database engine (mysql or sqlite)."""
    return HealthResponse(status="ok", database=get_engine(), version="1.0.0")


# ---------------------------------------------------------------------------
# Groups
# ---------------------------------------------------------------------------

@app.get("/groups", response_model=list[GroupResponse], tags=["Groups"])
def list_groups() -> list[GroupResponse]:
    """List all groups with quick member count, expense count, and total spend."""
    sql = """
        SELECT
            g.id,
            g.name,
            g.created_at,
            (SELECT COUNT(*) FROM users u WHERE u.group_id = g.id) AS member_count,
            (SELECT COUNT(*) FROM expenses e WHERE e.group_id = g.id) AS expense_count,
            COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.group_id = g.id), 0) AS total_spend
        FROM groups_tbl g
        ORDER BY g.id ASC
    """
    with get_db() as (conn, engine):
        rows = execute_fetchall(conn, engine, sql)

    return [
        GroupResponse(
            id=int(r["id"]),
            name=str(r["name"]),
            created_at=r["created_at"],
            member_count=int(r["member_count"] or 0),
            expense_count=int(r["expense_count"] or 0),
            total_spend=round(float(r["total_spend"] or 0.0), 2),
        )
        for r in rows
    ]


@app.post(
    "/groups",
    response_model=GroupResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["Groups"],
)
def create_group(payload: GroupCreate) -> GroupResponse:
    """Create a new expense-sharing group with an optional PIN/access code."""
    p = placeholder()
    raw_code = (getattr(payload, "access_code", "") or "").strip()
    code_hash = hash_code(raw_code) if raw_code else None

    with get_db() as (conn, engine):
        group_id = execute_insert(
            conn,
            engine,
            f"INSERT INTO groups_tbl (name, access_code) VALUES ({p}, {p})",
            (payload.name, code_hash),
        )
        created = execute_fetchone(
            conn,
            engine,
            f"SELECT id, name, created_at FROM groups_tbl WHERE id = {p}",
            (group_id,),
        )

    assert created is not None
    return GroupResponse(
        id=int(created["id"]),
        name=str(created["name"]),
        created_at=created["created_at"],
        member_count=0,
        expense_count=0,
        total_spend=0.0,
    )


# ---------------------------------------------------------------------------
# Members
# ---------------------------------------------------------------------------

@app.get("/groups/{group_id}/members", response_model=list[MemberResponse], tags=["Members"])
def list_members(
    group_id: int,
    x_group_code: str | None = Header(default=None),
) -> list[MemberResponse]:
    """List all members belonging to a group."""
    p = placeholder()
    with get_db() as (conn, engine):
        group = _ensure_group_exists(conn, engine, group_id)
        _verify_group_access(group, x_group_code)
        rows = execute_fetchall(
            conn,
            engine,
            f"SELECT id, group_id, name, upi_id FROM users WHERE group_id = {p} ORDER BY id ASC",
            (group_id,),
        )

    return [
        MemberResponse(
            id=int(r["id"]),
            group_id=int(r["group_id"]),
            name=str(r["name"]),
            upi_id=r["upi_id"],
        )
        for r in rows
    ]


@app.post(
    "/groups/{group_id}/members",
    response_model=MemberResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["Members"],
)
def add_member(
    group_id: int,
    payload: MemberCreate,
    x_group_code: str | None = Header(default=None),
) -> MemberResponse:
    """Add a new member (with optional UPI ID) to a group."""
    p = placeholder()
    with get_db() as (conn, engine):
        group = _ensure_group_exists(conn, engine, group_id)
        _verify_group_access(group, x_group_code)
        member_id = execute_insert(
            conn,
            engine,
            f"INSERT INTO users (group_id, name, upi_id) VALUES ({p}, {p}, {p})",
            (group_id, payload.name, payload.upi_id),
        )
        created = execute_fetchone(
            conn,
            engine,
            f"SELECT id, group_id, name, upi_id FROM users WHERE id = {p}",
            (member_id,),
        )

    assert created is not None
    return MemberResponse(
        id=int(created["id"]),
        group_id=int(created["group_id"]),
        name=str(created["name"]),
        upi_id=created["upi_id"],
    )


# ---------------------------------------------------------------------------
# Expenses
# ---------------------------------------------------------------------------

@app.get("/groups/{group_id}/expenses", response_model=list[ExpenseResponse], tags=["Expenses"])
def list_expenses(
    group_id: int,
    x_group_code: str | None = Header(default=None),
) -> list[ExpenseResponse]:
    """List all expenses for a group (most recent first)."""
    p = placeholder()
    sql = f"""
        SELECT
            e.id,
            e.group_id,
            e.paid_by,
            u.name AS paid_by_name,
            e.description,
            e.amount,
            e.created_at
        FROM expenses e
        INNER JOIN users u ON u.id = e.paid_by
        WHERE e.group_id = {p}
        ORDER BY e.created_at DESC, e.id DESC
    """
    with get_db() as (conn, engine):
        group = _ensure_group_exists(conn, engine, group_id)
        _verify_group_access(group, x_group_code)
        rows = execute_fetchall(conn, engine, sql, (group_id,))

    return [
        ExpenseResponse(
            id=int(r["id"]),
            group_id=int(r["group_id"]),
            paid_by=int(r["paid_by"]),
            paid_by_name=str(r["paid_by_name"]),
            description=str(r["description"]),
            amount=round(float(r["amount"]), 2),
            created_at=r["created_at"],
        )
        for r in rows
    ]


@app.post(
    "/groups/{group_id}/expenses",
    response_model=ExpenseResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["Expenses"],
)
def add_expense(
    group_id: int,
    payload: ExpenseCreate,
    x_group_code: str | None = Header(default=None),
) -> ExpenseResponse:
    """Record a new shared expense paid by a member of the group."""
    p = placeholder()
    with get_db() as (conn, engine):
        group = _ensure_group_exists(conn, engine, group_id)
        _verify_group_access(group, x_group_code)
        payer = execute_fetchone(
            conn,
            engine,
            f"SELECT id, name FROM users WHERE id = {p} AND group_id = {p}",
            (payload.paid_by, group_id),
        )
        if not payer:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected payer does not belong to this group.",
            )

        expense_id = execute_insert(
            conn,
            engine,
            f"INSERT INTO expenses (group_id, paid_by, description, amount) VALUES ({p}, {p}, {p}, {p})",
            (group_id, payload.paid_by, payload.description, float(payload.amount)),
        )
        created = execute_fetchone(
            conn,
            engine,
            f"""
            SELECT e.id, e.group_id, e.paid_by, u.name AS paid_by_name,
                   e.description, e.amount, e.created_at
            FROM expenses e
            INNER JOIN users u ON u.id = e.paid_by
            WHERE e.id = {p}
            """,
            (expense_id,),
        )

    assert created is not None
    return ExpenseResponse(
        id=int(created["id"]),
        group_id=int(created["group_id"]),
        paid_by=int(created["paid_by"]),
        paid_by_name=str(created["paid_by_name"]),
        description=str(created["description"]),
        amount=round(float(created["amount"]), 2),
        created_at=created["created_at"],
    )


@app.delete("/expenses/{expense_id}", status_code=status.HTTP_200_OK, tags=["Expenses"])
def delete_expense(
    expense_id: int,
    x_group_code: str | None = Header(default=None),
) -> dict[str, Any]:
    """Delete an expense by ID."""
    p = placeholder()
    with get_db() as (conn, engine):
        exp = execute_fetchone(
            conn, engine, f"SELECT id, group_id FROM expenses WHERE id = {p}", (expense_id,)
        )
        if not exp:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Expense with id {expense_id} not found.",
            )
        group = _ensure_group_exists(conn, engine, int(exp["group_id"]))
        _verify_group_access(group, x_group_code)

        execute_delete(
            conn, engine, f"DELETE FROM expenses WHERE id = {p}", (expense_id,)
        )

    return {"deleted": True, "id": expense_id}


# ---------------------------------------------------------------------------
# Settlements (Greedy Cash-Flow Minimization)
# ---------------------------------------------------------------------------

@app.get(
    "/groups/{group_id}/settlements",
    response_model=SettlementSummary,
    tags=["Settlements"],
)
def get_settlements(
    group_id: int,
    x_group_code: str | None = Header(default=None),
) -> SettlementSummary:
    """Compute equal-split member balances and minimized settlement transfers."""
    p = placeholder()
    with get_db() as (conn, engine):
        group = _ensure_group_exists(conn, engine, group_id)
        _verify_group_access(group, x_group_code)
        members = execute_fetchall(
            conn,
            engine,
            f"SELECT id, name, upi_id FROM users WHERE group_id = {p} ORDER BY id ASC",
            (group_id,),
        )
        expenses = execute_fetchall(
            conn,
            engine,
            f"SELECT paid_by, amount FROM expenses WHERE group_id = {p}",
            (group_id,),
        )

    result = simplify_debts(members, expenses)

    return SettlementSummary(
        group_id=int(group["id"]),
        group_name=str(group["name"]),
        member_count=len(members),
        expense_count=len(expenses),
        total_spend=result["total_spend"],
        fair_share=result["fair_share"],
        max_possible_transfers=result["max_possible_transfers"],
        transfers_needed=len(result["settlements"]),
        balances=result["balances"],
        settlements=result["settlements"],
    )
