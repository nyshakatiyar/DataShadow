import { reconstructResult } from '../engine';

const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

// The server answers from bands alone. This card rebuilds the full answer on the device by adding
// the exact figures the server never saw, and re-checks the server's EMI instead of trusting it.
export default function FinalAnswer({ values, server }) {
  if (server.status !== 'ok') return null;
  const r = reconstructResult(values, server.data);
  if (!r) return null;

  const lower = server.data.decision === 'counter_offer';
  const rows = [
    ['Approved amount', inr(r.amount), 'derive', 'From the server'],
    ['Interest rate', `${r.ratePct}% p.a. for ${r.tenure} months`, 'derive', 'From the server'],
    ['Monthly EMI', inr(r.emi), 'remote', 'Recomputed here'],
    ['Share of income going to EMIs', `${Math.round(r.foir * 100)}%`, 'local', 'This device only'],
    ['Left each month after EMIs', inr(r.leftover), 'local', 'This device only'],
  ];

  return (
    <section className="panel final" aria-label="Final answer">
      <div className="panel-head">
        <h2>Final answer, assembled on your device</h2>
        <span className="hint">Server reply plus your exact figures</span>
      </div>
      <p className="final-headline">
        {lower
          ? `Eligible for ${inr(r.amount)}, lower than the ${inr(values.loanAmount)} you asked for`
          : `Eligible for ${inr(r.amount)}`}
      </p>
      <ul className="final-rows">
        {rows.map(([label, value, tone, source]) => (
          <li key={label}>
            <span className="label">{label}</span>
            <span className="value">{value}</span>
            <span className={`chip ${tone}`}>{source}</span>
          </li>
        ))}
      </ul>
      {r.verified ? (
        <p className="verified">Checked on this device: the server&rsquo;s EMI matches the recalculation.</p>
      ) : (
        <p className="error">
          The server quoted an EMI of {inr(server.data.emi)}, but this device calculates {inr(r.emi)}. Treat this result with caution.
        </p>
      )}
      <p className="hint">The server never saw your exact income or EMIs, so only this device can show what you keep each month.</p>
    </section>
  );
}