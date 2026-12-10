// Sensitive-data classification.
// 1) Declared sensitivity comes from the schema.
// 2) Detected sensitivity comes from scanning what the user actually typed.
//    If PII shows up where it doesn't belong (e.g. a PAN typed into "Employer"),
//    the field is escalated to HIGH and blocked from transmission.

export const DETECTORS = [
  { type: 'PAN',     regex: /(?<![A-Za-z0-9])[A-Za-z]{5}[0-9]{4}[A-Za-z](?![A-Za-z0-9])/g },
  { type: 'Aadhaar', regex: /(?<![\d+])\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)/g },
  { type: 'Phone',   regex: /(?<!\d)(?:\+91[\s-]?)?[6-9]\d{9}(?!\d)/g },
  { type: 'Email',   regex: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
];

const SCANNED_TYPES = new Set(['text', 'tel', 'email']);

export function detectPII(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const hits = [];
  for (const { type, regex } of DETECTORS) {
    for (const m of text.matchAll(regex)) hits.push({ type, match: m[0], index: m.index });
  }
  return hits;
}

export function classifyField(def, value) {
  const detected = SCANNED_TYPES.has(def.type) ? detectPII(value) : [];
  // PII is expected in the fields that are declared HIGH, so only count it as an escalation elsewhere.
  const escalated = detected.length > 0 && def.sensitivity !== 'high';
  return {
    declared: def.sensitivity,
    detected,
    escalated,
    effective: detected.length > 0 ? 'high' : def.sensitivity,
  };
}

// Format checks. Run locally, so a PAN can be validated without ever being sent.
const VALIDATORS = {
  pan: (v) => /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v.toUpperCase()) || 'Use the format ABCDE1234F',
  aadhaar: (v) => /^\d{4}[\s-]?\d{4}[\s-]?\d{4}$/.test(v) || 'Aadhaar has 12 digits',
  phone: (v) => /^(?:\+91[\s-]?)?[6-9]\d{9}$/.test(v) || 'Enter a 10-digit Indian mobile number',
  email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || 'Enter a valid email address',
  creditScore: (v) => (Number(v) >= 300 && Number(v) <= 900) || 'Credit score is between 300 and 900',
  monthlyIncome: (v) => Number(v) > 0 || 'Enter an amount above 0',
  loanAmount: (v) => Number(v) > 0 || 'Enter an amount above 0',
  tenureMonths: (v) => (Number(v) >= 6 && Number(v) <= 84) || 'Tenure is between 6 and 84 months',
};

// Returns null when valid (or empty), otherwise an error message.
export function validateField(def, value) {
  if (value === undefined || value === '') return null;
  const check = VALIDATORS[def.key];
  if (!check) return null;
  const result = check(String(value));
  return result === true ? null : result;
}
