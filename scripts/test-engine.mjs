import assert from 'node:assert/strict';
import { detectPII, validateField, FIELD_BY_KEY, routeField, routeAll, summarize } from '../src/engine/index.js';

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok  ', name); };
const types = (s) => detectPII(s).map((d) => d.type);

test('detects PAN, Aadhaar, phone, email', () => {
  assert.deepEqual(types('my pan is ABCDE1234F'), ['PAN']);
  assert.deepEqual(types('1234 5678 9012'), ['Aadhaar']);
  assert.deepEqual(types('call 9876543210'), ['Phone']);
  assert.deepEqual(types('call +919876543210'), ['Phone']);
  assert.deepEqual(types('write to asha@example.com'), ['Email']);
});

test('does not flag ordinary text or numbers', () => {
  assert.deepEqual(types('Acme Pvt Ltd'), []);
  assert.deepEqual(types('Jaipur'), []);
  assert.deepEqual(types('500000'), []);
});

test('12-digit Aadhaar is not also reported as a phone number', () => {
  assert.deepEqual(types('987654321098'), ['Aadhaar']);
});

test('validators', () => {
  assert.equal(validateField(FIELD_BY_KEY.pan, 'ABCDE1234F'), null);
  assert.ok(validateField(FIELD_BY_KEY.pan, 'ABC123'));
  assert.ok(validateField(FIELD_BY_KEY.creditScore, '1200'));
  assert.equal(validateField(FIELD_BY_KEY.creditScore, ''), null);
});

test('high-sensitivity ID stays LOCAL', () => {
  assert.equal(routeField(FIELD_BY_KEY.pan, 'ABCDE1234F').action, 'LOCAL');
  assert.equal(routeField(FIELD_BY_KEY.name, 'Asha Verma').action, 'LOCAL');
});

test('medium fields the server needs are DERIVEd', () => {
  assert.equal(routeField(FIELD_BY_KEY.monthlyIncome, '70000').action, 'DERIVE');
  assert.equal(routeField(FIELD_BY_KEY.dob, '2003-03-14').action, 'DERIVE');
});

test('low sensitivity fields go REMOTE as entered', () => {
  assert.equal(routeField(FIELD_BY_KEY.loanAmount, '500000').action, 'REMOTE');
  assert.equal(routeField(FIELD_BY_KEY.employmentType, 'salaried').action, 'REMOTE');
});

test('PII typed into the wrong field is escalated and blocked', () => {
  const d = routeField(FIELD_BY_KEY.city, 'ABCDE1234F');
  assert.equal(d.escalated, true);
  assert.equal(d.action, 'LOCAL');
  const e = routeField(FIELD_BY_KEY.employer, '9876543210');
  assert.equal(e.escalated, true);
  assert.equal(e.action, 'LOCAL');
});

test('offline defers anything that would leave the device', () => {
  assert.equal(routeField(FIELD_BY_KEY.monthlyIncome, '70000', { online: false }).deferred, true);
  assert.equal(routeField(FIELD_BY_KEY.loanAmount, '500000', { online: false }).deferred, true);
  assert.equal(routeField(FIELD_BY_KEY.pan, 'ABCDE1234F', { online: false }).deferred, false);
});

test('no raw high-sensitivity field is ever routed REMOTE', () => {
  const values = {
    name: 'Asha Verma', pan: 'ABCDE1234F', aadhaar: '1234 5678 9012', phone: '9876543210',
    email: 'asha@example.com', dob: '2003-03-14', monthlyIncome: '70000', existingEmi: '12000',
    creditScore: '742', employer: 'Acme Pvt Ltd', employmentType: 'salaried', city: 'Jaipur',
    loanAmount: '500000', tenureMonths: '36',
  };
  const decisions = routeAll(values);
  for (const d of decisions) assert.ok(!(d.action === 'REMOTE' && d.effective === 'high'), d.key);
  const s = summarize(decisions);
  assert.deepEqual(s, { filled: 14, local: 6, derived: 5, remote: 3, escalated: 0, queued: 0 });
});

console.log(`\n${passed} tests passed`);
