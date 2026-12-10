// Computation classification and result reconstruction.
//
// The router (router.js) decides where each FIELD goes. This file does the same for each COMPUTATION:
// it lists what the app calculates, which inputs each calculation needs, and where it should run.
// It also rebuilds the final answer on the device from the server's reply plus the exact figures
// the server never saw.

import { FIELD_BY_KEY } from './schema.js';
import { emi } from './compute.js';

export const COMPUTATIONS = [
  {
    id: 'pii-scan', label: 'Scan for personal identifiers',
    inputs: ['name', 'pan', 'aadhaar', 'phone', 'email', 'employer', 'city'],
    note: 'Reads the raw text you type, so it has to run where the text is.',
  },
  {
    id: 'bands', label: 'Generalise exact values into bands',
    inputs: ['dob', 'monthlyIncome', 'existingEmi', 'creditScore', 'city'],
  },
  { id: 'dti', label: 'Debt-to-income ratio', inputs: ['monthlyIncome', 'existingEmi'] },
  { id: 'emi', label: 'Estimated EMI', inputs: ['loanAmount', 'tenureMonths'] },
  { id: 'risk', label: 'Risk score', inputs: ['creditScore', 'monthlyIncome', 'existingEmi', 'loanAmount', 'tenureMonths'] },
  {
    id: 'decision', label: 'Eligibility decision and pricing',
    inputs: ['dob', 'monthlyIncome', 'existingEmi', 'creditScore', 'city', 'employmentType', 'loanAmount', 'tenureMonths'],
    needsServer: true,
    receives: ['age band', 'income band', 'debt band', 'credit band', 'state code', 'employment type', 'loan amount', 'tenure'],
  },
  {
    id: 'reconstruct', label: 'Assemble the final answer',
    inputs: ['monthlyIncome', 'existingEmi', 'loanAmount', 'tenureMonths'],
    note: 'Combines the server\u2019s reply with your exact figures, which the server never saw.',
  },
];

const plain = (field) => field.label.replace(/\s*\(.*\)\s*$/, '').replace(/^./, (c) => c.toLowerCase());

// Where should this computation run, and why?
export function classifyComputation(c) {
  if (c.needsServer) {
    return {
      where: 'REMOTE',
      reason: `Needs the lender\u2019s rules, which live on the server. It receives only derived inputs: ${c.receives.join(', ')}.`,
    };
  }
  if (c.note) return { where: 'LOCAL', reason: c.note };
  const sensitive = c.inputs.map((k) => FIELD_BY_KEY[k]).filter((f) => f && f.sensitivity !== 'low');
  if (sensitive.length) {
    return { where: 'LOCAL', reason: `Uses exact ${sensitive.map(plain).join(' and ')}, which never leave this device.` };
  }
  return { where: 'LOCAL', reason: 'Needs nothing from the server, so it runs here with no round trip.' };
}

export function computationPlan({ online = true } = {}) {
  return COMPUTATIONS.map((c) => {
    const { where, reason } = classifyComputation(c);
    const held = !online && where === 'REMOTE';
    return {
      id: c.id,
      label: c.label,
      where,
      reason,
      inputs: c.inputs.map((k) => FIELD_BY_KEY[k].label),
      held,
      fallback: held ? 'Offline: the on-device estimate is shown until the server can be reached.' : null,
    };
  });
}

// Rebuild the final answer from the server's reply and the exact figures that stayed on the device.
// Returns null when the server did not approve an amount.
export function reconstructResult(values, server) {
  if (!server || !server.approvedAmount || !server.ratePct) return null;
  const income = Number(values.monthlyIncome);
  const existing = Number(values.existingEmi);
  const tenure = Number(values.tenureMonths);
  if (![income, existing, tenure].every(Number.isFinite) || income <= 0 || tenure <= 0) return null;

  const exactEmi = Math.round(emi(server.approvedAmount, server.ratePct, tenure));
  const obligations = existing + exactEmi;
  return {
    amount: server.approvedAmount,
    ratePct: server.ratePct,
    tenure,
    emi: exactEmi,
    foir: Math.round((obligations / income) * 1000) / 1000,
    leftover: Math.round(income - obligations),
    // The device does not take the server's EMI on trust: it recomputes it.
    verified: Math.abs(exactEmi - server.emi) <= 1,
  };
}
