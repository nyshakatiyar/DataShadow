import { useEffect, useMemo, useState } from 'react';
import {
  buildPayload, buildTraditionalPayload, payloadStats, sensitiveFieldCount,
} from '../engine';

const ACTION_SHORT = { LOCAL: 'Stays on device', DERIVE: 'Derived', REMOTE: 'Sent as entered' };

// Raw data | decisions | what the server receives, with a Traditional vs DataShadow switch.
export default function ShadowPanel({ values, decisions, onTryRaw, initialMode = 'datashadow' }) {
  const [mode, setMode] = useState(initialMode);
  const [rawResult, setRawResult] = useState(null);

  // A refusal only describes the profile and mode it was tried with.
  useEffect(() => { setRawResult(null); }, [values, mode]);

  const traditional = useMemo(() => buildTraditionalPayload(values), [values]);
  const shadow = useMemo(() => buildPayload(values, decisions), [values, decisions]);
  const stats = useMemo(() => payloadStats(values, shadow), [values, shadow]);

  const rows = decisions.filter((d) => !d.empty);
  if (rows.length === 0) {
    return (
      <section className="panel shadow">
        <h2>Shadow Panel</h2>
        <p className="empty">Fill the form to see what would leave your device.</p>
      </section>
    );
  }

  const isTraditional = mode === 'traditional';
  const sent = isTraditional ? traditional : shadow;
  const sentBytes = isTraditional ? stats.rawBytes : stats.sentBytes;
  const exposed = sensitiveFieldCount(sent);

  return (
    <section className="panel shadow" aria-label="Shadow Panel">
      <div className="shadow-head">
        <h2>Shadow Panel</h2>
        <div className="seg" role="group" aria-label="Compare modes">
          <button type="button" aria-pressed={isTraditional} onClick={() => setMode('traditional')}>Traditional app</button>
          <button type="button" aria-pressed={!isTraditional} onClick={() => setMode('datashadow')}>DataShadow</button>
        </div>
      </div>
      <p className="shadow-note">
        {isTraditional
          ? 'A typical app uploads the whole profile, so the server ends up holding your PAN, Aadhaar, income and credit score.'
          : 'The browser classifies each field and sends only derived values. Identity fields never leave this device.'}
      </p>

      <div className="metrics">
        <div className={`metric ${exposed > 0 ? 'bad' : 'good'}`}>
          <strong>{exposed}</strong><span>sensitive fields sent</span>
        </div>
        <div className="metric">
          <strong>{Object.keys(sent).length}</strong><span>fields sent</span>
        </div>
        <div className="metric">
          <strong>{sentBytes}</strong>
          <span>bytes sent{!isTraditional && stats.reductionPct > 0 ? `, ${stats.reductionPct}% less than a traditional app` : ''}</span>
        </div>
      </div>

      <div className="shadow-grid">
        <div className="shadow-col">
          <h3>Your data</h3>
          <ul className={`kv ${isTraditional ? 'exposed' : ''}`}>
            {rows.map((d) => (
              <li key={d.key}>
                <span className={`dot ${d.effective}`} />
                <span className="k">{d.label}</span>
                <span className="v">{values[d.key]}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="shadow-col">
          <h3>Decision</h3>
          <ul className="kv">
            {rows.map((d) => (
              <li key={d.key}>
                <span className="k">{d.label}</span>
                {isTraditional
                  ? <span className="chip uploaded">Uploaded</span>
                  : <span className={`chip ${d.action.toLowerCase()}`}>{ACTION_SHORT[d.action]}</span>}
              </li>
            ))}
          </ul>
        </div>

        <div className="shadow-col">
          <h3>{isTraditional ? 'What a traditional server receives' : 'What the DataShadow server receives'}</h3>
                    <pre>{JSON.stringify(sent, null, 2)}</pre>
          {isTraditional && onTryRaw && (
            <div className="rawtest">
              <button type="button" onClick={async () => setRawResult(await onTryRaw())}>Try sending this to the DataShadow server</button>
              {rawResult && (
                <p className={rawResult.accepted || rawResult.unreachable ? 'error' : 'refused'}>
                  {rawResult.status ? `Refused (${rawResult.status}). ` : ''}{rawResult.message}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}