import assert from 'node:assert/strict';
import {
  ageBand, incomeBand, dtiBand, creditBand, regionCode, emi, assess,
    routeAll, buildPayload, payloadStats, buildTraditionalPayload, sensitiveFieldCount,
      summarize, decisionLines, summaryLine, payloadLine,
      computationPlan, classifyComputation, reconstructResult,
} from '../src/engine/index.js';

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok  ', name); };
const NOW = new Date('2026-12-02');

const SAMPLE = {
  name: 'Asha Verma', pan: 'ABCDE1234F', aadhaar: '2345 6789 0123', phone: '9876543210',
  email: 'asha.verma@example.com', dob: '2000-03-14', monthlyIncome: '70000', existingEmi: '12000',
  creditScore: '742', employer: 'Acme Pvt Ltd', employmentType: 'salaried', city: 'Jaipur',
  loanAmount: '500000', tenureMonths: '36',
};

test('age bands, including birthday boundaries', () => {
  assert.equal(ageBand('2000-03-14', NOW), '25-29');
  assert.equal(ageBand('2010-01-01', NOW), 'under-18');
  assert.equal(ageBand('2001-12-03', NOW), '18-24'); // turns 25 tomorrow
  assert.equal(ageBand('2001-12-02', NOW), '25-29'); // turns 25 today
  assert.equal(ageBand('not a date', NOW), null);
});

test('income, dti and credit bands (lower edge belongs to the higher band)', () => {
  assert.equal(incomeBand(24999), '<25k');
  assert.equal(incomeBand(25000), '25-50k');
  assert.equal(incomeBand(70000), '50-75k');
  assert.equal(incomeBand(200000), '2L+');
  assert.equal(dtiBand(0.0999), '<10%');
  assert.equal(dtiBand(0.1), '10-20%');
  assert.equal(dtiBand(0.4), '40%+');
  assert.equal(creditBand(699), '650-700');
  assert.equal(creditBand(700), '700-750');
  assert.equal(creditBand(800), '800+');
});

test('region code generalises city, unknown becomes OTHER', () => {
  assert.equal(regionCode('  jaipur '), 'RJ');
  assert.equal(regionCode('Atlantis'), 'OTHER');
});

test('EMI formula', () => {
  assert.equal(Math.round(emi(500000, 12, 36)), 16607);
  assert.equal(emi(120000, 0, 12), 10000);
});

test('on-device assessment for the sample profile', () => {
  const a = assess(SAMPLE);
  assert.equal(a.proposedEmi, 16607);
  assert.ok(Math.abs(a.foir - 0.409) < 0.002);
  assert.equal(a.verdict, 'likely eligible');
  assert.ok(a.riskScore > 0.4 && a.riskScore < 0.42);
  assert.equal(assess({ ...SAMPLE, creditScore: '' }), null);
});

test('payload contains only derived values and low-sensitivity inputs', () => {
  const payload = buildPayload(SAMPLE, routeAll(SAMPLE), NOW);
  const { localRiskScore, ...rest } = payload;
  assert.deepEqual(rest, {
    ageBand: '25-29', incomeBand: '50-75k', dtiBand: '10-20%', creditBand: '700-750',
    regionCode: 'RJ', employmentType: 'salaried', loanAmount: 500000, tenureMonths: 36,
  });
  assert.equal(typeof localRiskScore, 'number');
});

test('no raw sensitive value appears anywhere in the payload', () => {
  const json = JSON.stringify(buildPayload(SAMPLE, routeAll(SAMPLE), NOW));
  for (const secret of ['Asha', 'ABCDE1234F', '2345', '9876543210', 'example.com', 'Acme', 'Jaipur', '70000', '12000', '742']) {
    assert.ok(!json.includes(secret), `leaked ${secret}`);
  }
});

test('PII typed into City is blocked from the payload', () => {
  const values = { ...SAMPLE, city: 'ABCDE1234F' };
  const payload = buildPayload(values, routeAll(values), NOW);
  assert.ok(!('regionCode' in payload));
  assert.ok(!JSON.stringify(payload).includes('ABCDE1234F'));
});

test('payload stats show the reduction', () => {
  const payload = buildPayload(SAMPLE, routeAll(SAMPLE), NOW);
  const s = payloadStats(SAMPLE, payload);
  assert.equal(s.rawFields, 14);
  assert.equal(s.sentFields, 9);
  assert.ok(s.sentBytes < s.rawBytes && s.reductionPct > 0);
});

test('traditional payload is the whole profile, PAN included', () => {
  const t = buildTraditionalPayload(SAMPLE);
  assert.equal(Object.keys(t).length, 14);
  assert.equal(t.pan, 'ABCDE1234F');
  assert.deepEqual(buildTraditionalPayload({ name: 'Asha', pan: '' }), { name: 'Asha' });
});

test('sensitive field count: 11 for traditional, 0 for DataShadow', () => {
  assert.equal(sensitiveFieldCount(buildTraditionalPayload(SAMPLE)), 11);
  assert.equal(sensitiveFieldCount(buildPayload(SAMPLE, routeAll(SAMPLE), NOW)), 0);
});

test('what-if: a bigger loan worsens the on-device verdict', () => {
  assert.equal(assess({ ...SAMPLE, loanAmount: '300000' }).verdict, 'likely eligible');
  assert.equal(assess({ ...SAMPLE, loanAmount: '1500000' }).verdict, 'unlikely');
});

test('event log: one line per filled field, with the reason', () => {
  const lines = decisionLines(routeAll(SAMPLE));
  assert.equal(lines.length, 14);
  const pan = lines.find((l) => l.text.startsWith('PAN'));
  assert.ok(pan.text.includes('stays on this device'));
  assert.equal(pan.level, 'info');
  assert.equal(decisionLines(routeAll({})).length, 0);
});

test('event log: misplaced PII is flagged as a warning', () => {
  const values = { ...SAMPLE, city: 'ABCDE1234F' };
  const city = decisionLines(routeAll(values)).find((l) => l.text.startsWith('City'));
  assert.equal(city.level, 'warn');
  assert.ok(summaryLine(summarize(routeAll(values))).includes('blocked'));
});

test('event log: summary and payload lines', () => {
  const decisions = routeAll(SAMPLE);
  assert.equal(summaryLine(summarize(decisions)), 'Classified 14 fields: 6 stay on this device, 5 derived, 3 sent as entered.');
  const stats = payloadStats(SAMPLE, buildPayload(SAMPLE, decisions, NOW));
  assert.ok(payloadLine(stats).startsWith('Payload built: 9 fields, '));
  assert.ok(payloadLine(stats).includes('instead of 14 fields'));
});

test('computation plan: exact-value maths is LOCAL, the lender rules are REMOTE', () => {
  const plan = Object.fromEntries(computationPlan().map((c) => [c.id, c]));
  for (const id of ['pii-scan', 'bands', 'dti', 'emi', 'risk', 'reconstruct']) assert.equal(plan[id].where, 'LOCAL', id);
  assert.equal(plan.decision.where, 'REMOTE');
  assert.ok(plan.dti.reason.includes('exact monthly income and existing EMIs'));
  assert.ok(plan.emi.reason.includes('no round trip'));
  assert.ok(plan.decision.reason.includes('age band'));
});

test('computation plan: offline holds only the remote computation', () => {
  const held = computationPlan({ online: false }).filter((c) => c.held).map((c) => c.id);
  assert.deepEqual(held, ['decision']);
  assert.equal(computationPlan({ online: true }).some((c) => c.held), false);
});

test('rule: anything needing server knowledge is REMOTE, sensitive inputs stay LOCAL', () => {
  assert.equal(classifyComputation({ inputs: ['creditScore'] }).where, 'LOCAL');
  assert.equal(classifyComputation({ inputs: ['loanAmount'], needsServer: true, receives: ['loan amount'] }).where, 'REMOTE');
});

test('reconstruction: final answer uses exact figures the server never saw', () => {
  const server = { decision: 'eligible', approvedAmount: 500000, ratePct: 12, emi: 16607 };
  const r = reconstructResult(SAMPLE, server);
  assert.equal(r.emi, 16607);
  assert.equal(r.leftover, 41393);           // 70000 - 12000 - 16607
  assert.ok(Math.abs(r.foir - 0.409) < 0.002);
  assert.equal(r.verified, true);
});

test('reconstruction: the device catches a server EMI that does not add up', () => {
  const r = reconstructResult(SAMPLE, { approvedAmount: 500000, ratePct: 12, emi: 20000 });
  assert.equal(r.verified, false);
});

test('reconstruction: nothing to rebuild when the server approved no amount', () => {
  assert.equal(reconstructResult(SAMPLE, { decision: 'declined', approvedAmount: null, ratePct: null }), null);
  assert.equal(reconstructResult(SAMPLE, null), null);
});

console.log(`\n${passed} tests passed`);