import { useEffect, useState } from 'react';
import { assess } from '../engine';
import { getRequestCount } from '../api.js';

const MIN = 50000;
const MAX = 1500000;
const STEP = 10000;
const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
const clamp = (n) => Math.min(MAX, Math.max(MIN, n));
const TONE = { 'likely eligible': 'good', borderline: 'warn', unlikely: 'bad' };

// Drag the loan amount and watch the on-device verdict change. Nothing is sent anywhere.
export default function WhatIf({ values }) {
  const [amount, setAmount] = useState(null);
  const [moves, setMoves] = useState(0);

  // Follow the form's loan amount whenever it changes.
  useEffect(() => { setAmount(null); }, [values.loanAmount]);

  const fromForm = Number(values.loanAmount);
  const current = clamp(amount ?? (Number.isFinite(fromForm) && fromForm > 0 ? fromForm : 500000));
  const result = assess({ ...values, loanAmount: String(current) });

  const onChange = (e) => {
    setAmount(Number(e.target.value));
    setMoves((m) => m + 1);
  };

  return (
    <section className="panel whatif" aria-label="What if">
      <div className="panel-head">
        <h2>What if I borrow a different amount?</h2>
        <span className="hint">Calculated on this device. No network needed.</span>
      </div>

      {!result ? (
        <p className="empty">Fill income, existing EMIs, credit score and tenure to try different amounts.</p>
      ) : (
        <>
          <div className="slider-row">
            <output className="slider-value">{inr(current)}</output>
            <input type="range" min={MIN} max={MAX} step={STEP} value={current} onChange={onChange} aria-label="Loan amount" />
            <div className="slider-scale"><span>{inr(MIN)}</span><span>{inr(MAX)}</span></div>
          </div>

          <div className="metrics">
            <div className="metric"><strong>{inr(result.proposedEmi)}</strong><span>estimated EMI at {result.assumedRate}%</span></div>
            <div className="metric"><strong>{Math.round(result.foir * 100)}%</strong><span>of income goes to EMIs</span></div>
            <div className="metric"><strong>{result.riskScore}</strong><span>risk score</span></div>
            <div className={`metric ${TONE[result.verdict]}`}><strong>{result.verdict}</strong><span>on-device view</span></div>
          </div>

          <div className="meter" aria-hidden="true">
            <div className={`meter-fill ${TONE[result.verdict]}`} style={{ width: `${Math.min(100, result.foir * 100)}%` }} />
            <div className="meter-tick" style={{ left: '50%' }} />
            <div className="meter-tick" style={{ left: '60%' }} />
          </div>
          <div className="meter-labels" aria-hidden="true">
            <span style={{ left: '50%' }}>50%</span>
            <span style={{ left: '60%' }}>60%</span>
          </div>

          <p className="counters">
            <span>Recalculated <strong>{moves}</strong> times</span>
            <span>Server requests so far: <strong>{getRequestCount()}</strong></span>
          </p>
        </>
      )}
    </section>
  );
}