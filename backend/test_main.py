from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

OK = {
    "ageBand": "25-29", "incomeBand": "50-75k", "dtiBand": "10-20%", "creditBand": "700-750",
    "regionCode": "RJ", "employmentType": "salaried", "loanAmount": 500000, "tenureMonths": 36,
    "localRiskScore": 0.41,
}
passed = 0


def check(name, cond):
    global passed
    assert cond, name
    passed += 1
    print("ok  ", name)


r = client.post("/eligibility", json=OK)
check("derived payload is accepted", r.status_code == 200)
body = r.json()
check("sample profile is eligible at 12%", body["decision"] == "eligible" and body["ratePct"] == 12.0 and body["emi"] == 16607)
check("server echoes only the fields it received", body["receivedFields"] == sorted(OK.keys()))

for field, value in [("pan", "ABCDE1234F"), ("name", "Asha Verma"), ("monthlyIncome", 70000), ("city", "Jaipur")]:
    r = client.post("/eligibility", json={**OK, field: value})
    check(f"raw '{field}' is rejected with 400", r.status_code == 400 and r.json()["detail"]["error"] == "raw_sensitive_field_rejected")

r = client.post("/eligibility", json={**OK, "regionCode": "9876543210"})
check("phone number hidden in a value is rejected", r.status_code == 400 and r.json()["detail"]["error"] == "pii_in_value_rejected")

r = client.post("/eligibility", json={**OK, "surprise": 1})
check("unknown field is rejected with 422", r.status_code == 422)

r = client.post("/eligibility", json={**OK, "loanAmount": 1_000_000})
check("amount above the income cap becomes a counter-offer", r.json()["decision"] == "counter_offer" and r.json()["approvedAmount"] == 600000)

r = client.post("/eligibility", json={**OK, "creditBand": "<650"})
check("credit below the minimum is declined", r.json()["decision"] == "declined")

r = client.post("/eligibility", json={**OK, "ageBand": "under-18"})
check("under 18 is declined", r.json()["decision"] == "declined")

r = client.post("/eligibility", json={**OK, "dtiBand": "30-40%", "incomeBand": "25-50k"})
check("middling profile is referred", r.json()["decision"] == "refer")

print(f"\n{passed} tests passed")