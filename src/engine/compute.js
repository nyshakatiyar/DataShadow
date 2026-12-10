// On-device assessment. Runs in a Web Worker (step 2), so exact income, EMIs and credit score
// are used here and never leave the browser.

export const INDICATIVE_RATE = 12; // % p.a., used only for the local estimate

export function emi(principal, annualRatePct, months) {
  const r = annualRatePct / 12 / 100;
  if (r === 0) return principal / months;
  const f = Math.pow(1 + r, months);
  return (principal * r * f) / (f - 1);
}

const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const has = (values, k) => values[k] !== undefined && values[k] !== '';

// Returns null until every input needed for the estimate is present.
export function assess(values) {
  for (const k of ['monthlyIncome', 'existingEmi', 'creditScore', 'loanAmount', 'tenureMonths']) {
    if (!has(values, k)) return null;
  }
  const income = Number(values.monthlyIncome);
  const existing = Number(values.existingEmi);
  const score = Number(values.creditScore);
  const loan = Number(values.loanAmount);
  const tenure = Number(values.tenureMonths);
  if (![income, existing, score, loan, tenure].every(Number.isFinite)) return null;
  if (income <= 0 || loan <= 0 || tenure <= 0 || existing < 0) return null;

  const proposedEmi = emi(loan, INDICATIVE_RATE, tenure);
  const dti = existing / income;                       // existing obligations only
  const foir = (existing + proposedEmi) / income;      // obligations after this loan
  const creditRisk = clamp((850 - score) / 550);
  const obligationRisk = clamp(foir / 0.6);
  const riskScore = 0.55 * creditRisk + 0.45 * obligationRisk;

  let verdict = 'unlikely';
  if (score >= 700 && foir <= 0.5) verdict = 'likely eligible';
  else if (score >= 650 && foir <= 0.6) verdict = 'borderline';

  return {
    proposedEmi: Math.round(proposedEmi),
    dti: Math.round(dti * 1000) / 1000,
    foir: Math.round(foir * 1000) / 1000,
    riskScore: Math.round(riskScore * 100) / 100,
    verdict,
    assumedRate: INDICATIVE_RATE,
  };
}