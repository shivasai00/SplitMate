"""Pydantic request and response schemas for the SplitMate REST API."""

from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, Field, field_validator


# ---------------------------------------------------------------------------
# Groups
# ---------------------------------------------------------------------------

class GroupCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120, examples=["Goa Trip"])
    access_code: Optional[str] = Field(default="", max_length=64, examples=["1234"])

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Group name cannot be empty.")
        return cleaned

    @field_validator("access_code")
    @classmethod
    def strip_access_code(cls, v: Optional[str]) -> str:
        if v is None:
            return ""
        return v.strip()


class GroupResponse(BaseModel):
    id: int
    name: str
    created_at: datetime
    member_count: int = 0
    expense_count: int = 0
    total_spend: float = 0.0


# ---------------------------------------------------------------------------
# Members (Users)
# ---------------------------------------------------------------------------

class MemberCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, examples=["Shiva"])
    upi_id: Optional[str] = Field(default=None, max_length=120, examples=["shiva@okaxis"])

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Member name cannot be empty.")
        return cleaned

    @field_validator("upi_id")
    @classmethod
    def normalize_upi(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            return None
        if "@" not in cleaned or " " in cleaned:
            raise ValueError("UPI ID must be in a valid format like name@okaxis.")
        return cleaned


class MemberResponse(BaseModel):
    id: int
    group_id: int
    name: str
    upi_id: Optional[str] = None


# ---------------------------------------------------------------------------
# Expenses
# ---------------------------------------------------------------------------

class ExpenseCreate(BaseModel):
    paid_by: int = Field(..., gt=0, description="Member ID who paid this expense")
    description: str = Field(..., min_length=1, max_length=255, examples=["Hotel Room"])
    amount: Decimal = Field(..., gt=0, max_digits=10, decimal_places=2, examples=[1500.00])
    proof_url: Optional[str] = Field(default=None, max_length=500)

    @field_validator("description")
    @classmethod
    def strip_description(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Description cannot be empty.")
        return cleaned

    @field_validator("amount")
    @classmethod
    def validate_positive(cls, v: Decimal) -> Decimal:
        if v <= 0:
            raise ValueError("Amount must be greater than zero.")
        return round(v, 2)

    @field_validator("proof_url")
    @classmethod
    def normalize_proof_url(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None


class ExpenseResponse(BaseModel):
    id: int
    group_id: int
    paid_by: int
    paid_by_name: str
    description: str
    amount: float
    proof_url: Optional[str] = None
    created_at: datetime


# ---------------------------------------------------------------------------
# Balances & Settlements
# ---------------------------------------------------------------------------

class MemberBalance(BaseModel):
    user_id: int
    name: str
    upi_id: Optional[str] = None
    total_paid: float
    fair_share: float
    net_balance: float  # > 0 gets back, < 0 owes, == 0 settled


class SettlementTransfer(BaseModel):
    from_id: int
    from_name: str
    to_id: int
    to_name: str
    to_upi: Optional[str] = None
    amount: float
    upi_link: Optional[str] = None


class SettlementSummary(BaseModel):
    group_id: int
    group_name: str
    member_count: int
    expense_count: int
    total_spend: float
    fair_share: float
    max_possible_transfers: int
    transfers_needed: int
    balances: list[MemberBalance]
    settlements: list[SettlementTransfer]


# ---------------------------------------------------------------------------
# Settlement Payments (2-step Paid -> Approve with optional image proof)
# ---------------------------------------------------------------------------

class SettlementPaymentCreate(BaseModel):
    from_user_id: int = Field(..., gt=0, description="Member ID who paid")
    to_user_id: int = Field(..., gt=0, description="Member ID who receives")
    amount: Decimal = Field(..., gt=0, max_digits=10, decimal_places=2, examples=[500.00])
    proof_url: Optional[str] = Field(default=None, max_length=500)

    @field_validator("amount")
    @classmethod
    def validate_positive(cls, v: Decimal) -> Decimal:
        if v <= 0:
            raise ValueError("Amount must be greater than zero.")
        return round(v, 2)

    @field_validator("proof_url")
    @classmethod
    def normalize_proof_url(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None


class SettlementPaymentResponse(BaseModel):
    id: int
    group_id: int
    from_user_id: int
    to_user_id: int
    amount: float
    proof_url: Optional[str] = None
    status: str  # "pending" | "approved"
    paid_at: datetime


class HealthResponse(BaseModel):
    status: str
    database: str
    version: str
