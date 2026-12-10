import { computationPlan } from '../engine';

// Where each calculation runs, and why. This is the "classifying computation" half of the brief.
export default function ComputationPlan({ online }) {
  const plan = computationPlan({ online });
  return (
    <section className="panel plan" aria-label="Computation plan">
      <div className="panel-head">
        <h2>Computation plan</h2>
        <span className="hint">Where each calculation runs, and why</span>
      </div>
      <ol className="plan-list">
        {plan.map((c) => (
          <li key={c.id} className={`plan-row ${c.where.toLowerCase()}`}>
            <span className={`chip ${c.where === 'LOCAL' ? 'local' : 'derive'}`}>
              {c.where === 'LOCAL' ? 'On device' : 'On server'}
            </span>
            <div className="plan-body">
              <strong>{c.label}</strong>
              <p>{c.reason}</p>
              {c.held && <p className="queued">{c.fallback}</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}