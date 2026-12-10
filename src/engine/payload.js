// Builds the minimum representation the server is allowed to see.
// Only fields routed DERIVE or REMOTE contribute; LOCAL fields (and anything escalated) never appear.

import { ACTION, FIELD_BY_KEY } from './schema.js';
import { ageBand, incomeBand, dtiBand, creditBand, regionCode } from './transforms.js';
import { assess } from './compute.js';

// source field -> [name sent to the server, transform]
const DERIVERS = {
  dob: ['ageBand', (v, _all, now) => ageBand(v, now)],
  monthlyIncome: ['incomeBand', (v) => incomeBand(Number(v))],
  existingEmi: ['dtiBand', (v, all) => (all.monthlyIncome ? dtiBand(Number(v) / Number(all.monthlyIncome)) : null)],
  creditScore: ['creditBand', (v) => creditBand(Number(v))],
  city: ['regionCode', (v) => regionCode(v)],
};

const RAW = {
  employmentType: (v) => String(v),
  loanAmount: (v) => Number(v),
  tenureMonths: (v) => Number(v),
};

export function buildPayload(values, decisions, now = new Date(), assessment = assess(values)) {
  const payload = {};
  for (const d of decisions) {
    if (d.empty || d.action === ACTION.LOCAL) continue;
    if (d.action === ACTION.DERIVE && DERIVERS[d.key]) {
      const [name, fn] = DERIVERS[d.key];
      const out = fn(values[d.key], values, now);
      if (out !== null && out !== undefined) payload[name] = out;
    } else if (d.action === ACTION.REMOTE && RAW[d.key]) {
      payload[d.key] = RAW[d.key](values[d.key]);
    }
  }
  if (assessment) payload.localRiskScore = assessment.riskScore;
  return payload;
}

const bytes = (obj) => new TextEncoder().encode(JSON.stringify(obj)).length;

// Compares what a traditional app would upload (the whole profile) with what DataShadow sends.
export function payloadStats(values, payload) {
  const raw = buildTraditionalPayload(values);
  const rawBytes = bytes(raw);
  const sentBytes = bytes(payload);
  const rawFields = Object.keys(raw).length;
  const sentFields = Object.keys(payload).length;
  return {
    rawFields, sentFields, rawBytes, sentBytes,
    reductionPct: rawBytes ? Math.round((1 - sentBytes / rawBytes) * 100) : 0,
  };
}


// What a traditional app would upload: the whole profile, exactly as entered.
export function buildTraditionalPayload(values) {
  return Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined && v !== ''));
}

// How many raw high- or medium-sensitivity fields a payload carries.
export function sensitiveFieldCount(payload) {
  return Object.keys(payload).filter((k) => {
    const field = FIELD_BY_KEY[k];
    return field && field.sensitivity !== 'low';
  }).length;
}