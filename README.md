# DataShadow Loan Eligibility Checkr

A loan eligibility checker that keeps sensitive data on the device. The browser classifies every field, decides whether it stays local, is turned into a derived value, or is sent as entered, and the server only ever receives the minimum representation it needs.

> A typical app uploads your whole profile just to answer "am I eligible?". DataShadow sends **0 sensitive fields** instead of 11, and the server **refuses** a raw profile even if the browser tried to send one.

## Run it

Two terminals, from the project root.

**Backend (Python 3.10+)**

```bash
python -m venv .venv
source .venv/bin/activate         
pip install -r backend/requirements.txt
cd backend
uvicorn main:app --reload --port 8000
```

**Frontend (Node 18+)**

```bash
npm install
npm run dev                        # http://localhost:5173  
```

Then click **Fill sample data**, then **Check eligibility**.

## How it works

```
 form values
     |
     v
 classifier   finds PAN / Aadhaar / phone / email, even in the wrong field
     |
     v
 router       per field: LOCAL (stays here) | DERIVE (band) | REMOTE (as entered)
     |
     +--> Web Worker: exact EMI, obligation ratio, risk score (never leaves the device)
     |
     v
 payload      age band, income band, debt band, credit band, state code, loan terms
     |
     v
 server       accepts only derived fields, refuses raw ones, returns the decision
     |
     v
 device       rebuilds the final answer with the exact figures the server never saw,
              and re-checks the server's EMI
```

| Requirement | Where it lives |
|---|---|
| Sensitive-data classification | `src/engine/classifier.js`, `src/engine/schema.js` |
| Classifying computation | `src/engine/computation.js`, Computation plan panel |
| Automatic local vs remote decisions | `src/engine/router.js`, event log |
| Local computation | `src/engine/compute.js`, `src/workers/compute.worker.js` |
| Data minimization | `src/engine/transforms.js`, `src/engine/payload.js` |
| Remote computation | `backend/main.py` |
| Reconstructing the result without raw data | `reconstructResult` in `src/engine/computation.js`, Final answer card |
| Works under restricted connectivity | On-device estimate always available; server request held while offline and sent on reconnect |
| Functional result without raw data | The server decides from bands alone and agrees with the on-device estimate |

## What you see in the app

- **Hero:** an animation of the core idea. Identity details are turned back at the trust boundary, and only bands cross.
- **Privacy engine:** every field's sensitivity, decision and reason, live as you type.
- **Shadow Panel:** your data, the decision, and what the server receives, side by side. A switch compares a **Traditional app** (uploads everything) with **DataShadow**.
- **Computation plan:** each calculation, whether it runs on the device or the server, and why.
- **What-if slider:** drag the loan amount and watch EMI, obligation ratio and verdict update with zero server requests (a live counter shows it).
- **Results:** the on-device computation, the exact payload sent, and the server's response.
- **Final answer:** the server's reply combined with exact figures that never left the device, each line tagged with its source.
- **Event log:** timestamped decisions, network changes and server replies.
- **Raw-send test:** in Traditional mode, send the full profile to the DataShadow server and watch it refuse.

## Layout

```
src/
  engine/        schema, classifier, router, transforms, compute, payload, computation, eventlog
  workers/       compute.worker.js        on-device calculations in a Web Worker
  components/    Hero, ShadowPanel, ComputationPlan, WhatIf, FinalAnswer, EventLog
  App.jsx        form and page composition
  api.js         server calls and request counter
  config.js      project name and links
  compute-client.js
backend/
  main.py        FastAPI server and eligibility rules
  test_main.py
scripts/
  test-engine.mjs, test-compute.mjs, e2e.mjs
```

## Tests

```bash
npm run test:engine          # 31 tests: classifier, router, transforms, payload, computation, event log
cd backend && python test_main.py   # 13 tests
npm run test:e2e             # needs the backend running; checks the browser payload against the server
```

## Server defences

The server never trusts the browser. It rejects:

1. Known sensitive field names (`pan`, `name`, `monthlyIncome`, ...) with `400`.
2. Values that look like a PAN, Aadhaar, phone number or email with `400`.
3. Unknown fields and out-of-range values with `422`.

The browser also does not trust the server blindly: it recomputes the server's EMI and flags any mismatch.

## Scalability and feasibility

- The API is stateless and has no database, so it scales horizontally behind a load balancer.
- Most computation runs in the user's browser, which reduces server load as users grow.
- Band tables and eligibility rules are plain configuration, so a real lender could swap in its own.
- A production version would add authentication and a consented KYC step for the identity fields.

## Limitations

- Bands trade accuracy for privacy: a credit score of 699 and 700 fall in different bands, so results near a band edge can differ from an exact calculation.
- The on-device estimate assumes an indicative 12% rate. The server may quote a different rate for a credit band.
- The eligibility rules are a readable demo table, not a real lender's policy.
- The offline hold lives in memory, so reloading the page while offline loses the held request.
- Names, PAN and Aadhaar are never sent, so this pre-check cannot complete a real application.

## Acknowledgements

This project is adapted from the original [DataShadow – Loan Eligibility Checker](https://github.com/JSWLOM/DataShadow-Loan-Eligibility-Checkr), developed by [Om Jaiswal](https://github.com/JSWLOM).

The original codebase has been reused with the developer's permission as a foundation for independent development and further enhancements.

