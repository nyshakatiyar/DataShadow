"""DataShadow eligibility server.

The server only accepts the derived representation built in the browser. It never needs, and refuses to
accept, raw sensitive fields. Three layers of defence:
  1. Known sensitive field names are rejected outright (400).
  2. String values that look like PAN / Aadhaar / phone / email are rejected (400).
  3. A strict schema rejects any unknown field or out-of-range value (422).
"""
import re
from typing import Literal, Optional

from fastapi import Body, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, ValidationError

app = FastAPI(title="DataShadow eligibility API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["POST", "GET"],
    allow_headers=["Content-Type"],
)

SENSITIVE_KEYS = {
    "name", "pan", "aadhaar", "phone", "email", "dob", "monthlyIncome",
    "existingEmi", "creditScore", "employer", "city",
}

PII_PATTERNS = {
    "PAN": re.compile(r"(?<![A-Za-z0-9])[A-Za-z]{5}[0-9]{4}[A-Za-z](?![A-Za-z0-9])"),
    "Aadhaar": re.compile(r"(?<![\d+])\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)"),
    "Phone": re.compile(r"(?<!\d)(?:\+91[\s-]?)?[6-9]\d{9}(?!\d)"),
    "Email": re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"),
}


class DerivedProfile(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ageBand: Literal["under-18", "18-24", "25-29", "30-34", "35-44", "45-59", "60+"]
    incomeBand: Literal["<25k", "25-50k", "50-75k", "75k-1L", "1-2L", "2L+"]
    dtiBand: Literal["<10%", "10-20%", "20-30%", "30-40%", "40%+"]
    creditBand: Literal["<650", "650-700", "700-750", "750-800", "800+"]
    regionCode: str = Field(pattern=r"^[A-Z]{2,5}$")
    employmentType: Literal["salaried", "self-employed"]
    loanAmount: int = Field(gt=0, le=10_000_000)
    tenureMonths: int = Field(ge=6, le=84)
    localRiskScore: Optional[float] = Field(default=None, ge=0, le=1)


CREDIT_POINTS = {"<650": 0, "650-700": 1, "700-750": 2, "750-800": 3, "800+": 4}
DTI_POINTS = {"40%+": 0, "30-40%": 1, "20-30%": 2, "10-20%": 3, "<10%": 4}
INCOME_POINTS = {"<25k": 0, "25-50k": 1, "50-75k": 2, "75k-1L": 3, "1-2L": 4, "2L+": 4}
LOAN_CAP = {"<25k": 100_000, "25-50k": 300_000, "50-75k": 600_000, "75k-1L": 1_000_000, "1-2L": 2_000_000, "2L+": 4_000_000}
RATE_PENALTY = {"800+": 0.0, "750-800": 0.5, "700-750": 1.5, "650-700": 3.0}
BASE_RATE = 10.5


def emi(principal: float, annual_rate_pct: float, months: int) -> float:
    r = annual_rate_pct / 12 / 100
    f = (1 + r) ** months
    return principal * r * f / (f - 1)


def decide(p: DerivedProfile) -> dict:
    reasons = [f"Credit band {p.creditBand}", f"Existing obligations {p.dtiBand} of income", f"Income band {p.incomeBand}"]

    if p.ageBand == "under-18":
        return {"decision": "declined", "approvedAmount": None, "ratePct": None, "emi": None,
                "reasons": ["Applicant must be at least 18"]}
    if p.creditBand == "<650":
        return {"decision": "declined", "approvedAmount": None, "ratePct": None, "emi": None,
                "reasons": reasons + ["Credit band is below the minimum"]}

    total = 2 * CREDIT_POINTS[p.creditBand] + DTI_POINTS[p.dtiBand] + INCOME_POINTS[p.incomeBand]
    if total < 6:
        return {"decision": "declined", "approvedAmount": None, "ratePct": None, "emi": None,
                "reasons": reasons + [f"Combined score {total}/16 is below the cut-off"]}
    if total < 9:
        return {"decision": "refer", "approvedAmount": None, "ratePct": None, "emi": None,
                "reasons": reasons + [f"Combined score {total}/16 needs a manual review"]}

    rate = BASE_RATE + RATE_PENALTY[p.creditBand] + (0.5 if p.tenureMonths > 48 else 0.0)
    cap = LOAN_CAP[p.incomeBand]
    approved = min(p.loanAmount, cap)
    decision = "eligible" if approved == p.loanAmount else "counter_offer"
    if decision == "counter_offer":
        reasons.append(f"Requested amount is above the limit for this income band, offering {cap:,}")
    return {
        "decision": decision,
        "approvedAmount": approved,
        "ratePct": round(rate, 2),
        "emi": round(emi(approved, rate, p.tenureMonths)),
        "reasons": reasons + [f"Combined score {total}/16"],
    }


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/eligibility")
def eligibility(payload: dict = Body(...)):
    forbidden = sorted(k for k in payload if k in SENSITIVE_KEYS)
    if forbidden:
        raise HTTPException(400, detail={
            "error": "raw_sensitive_field_rejected",
            "message": "This server does not accept raw sensitive fields: " + ", ".join(forbidden),
            "fields": forbidden,
        })

    for key, value in payload.items():
        if isinstance(value, str):
            for label, pattern in PII_PATTERNS.items():
                if pattern.search(value):
                    raise HTTPException(400, detail={
                        "error": "pii_in_value_rejected",
                        "message": f"The value of '{key}' looks like a {label}. Personal identifiers are not accepted.",
                        "fields": [key],
                    })

    try:
        profile = DerivedProfile.model_validate(payload)
    except ValidationError as e:
        errors = [{"field": ".".join(str(x) for x in err["loc"]), "message": err["msg"]} for err in e.errors()]
        raise HTTPException(422, detail={
            "error": "invalid_payload",
            "message": "; ".join(f"{x['field']}: {x['message']}" for x in errors),
            "errors": errors,
        })

    result = decide(profile)
    result["receivedFields"] = sorted(payload.keys())
    return result