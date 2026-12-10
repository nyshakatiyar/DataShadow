// Needs the backend running on :8000. Checks that the browser-side payload and the server agree.
import assert from 'node:assert/strict';
import { routeAll, buildPayload } from '../src/engine/index.js';

const SAMPLE = {
  name: 'Asha Verma', pan: 'ABCDE1234F', aadhaar: '2345 6789 0123', phone: '9876543210',
  email: 'asha.verma@example.com', dob: '2000-03-14', monthlyIncome: '70000', existingEmi: '12000',
  creditScore: '742', employer: 'Acme Pvt Ltd', employmentType: 'salaried', city: 'Jaipur',
  loanAmount: '500000', tenureMonths: '36',
};
const URL = process.env.API_URL ?? 'http://127.0.0.1:8000/eligibility';
const post = (body) => fetch(URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const payload = buildPayload(SAMPLE, routeAll(SAMPLE));
const ok = await post(payload);
assert.equal(ok.status, 200, 'server should accept the engine payload');
const data = await ok.json();
console.log('ok   engine payload accepted:', data.decision, `at ${data.ratePct}%`, `EMI ${data.emi}`);

const bad = await post({ ...payload, pan: SAMPLE.pan });
assert.equal(bad.status, 400);
console.log('ok   raw PAN rejected:', (await bad.json()).detail.error);