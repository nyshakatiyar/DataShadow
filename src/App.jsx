import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FIELDS, routeAll, summarize, validateField,
  buildTraditionalPayload, decisionLines, summaryLine, payloadLine,
} from './engine';
import { runLocalCompute } from './compute-client.js';
import { checkEligibility } from './api.js';
import ShadowPanel from './components/ShadowPanel.jsx';
import WhatIf from './components/WhatIf.jsx';
import EventLog from './components/EventLog.jsx';
import ComputationPlan from './components/ComputationPlan.jsx';
import FinalAnswer from './components/FinalAnswer.jsx';
import Hero from './components/Hero.jsx';
import { PROJECT } from './config.js';

const SAMPLE = {
  name: 'Asha Verma', pan: 'ABCDE1234F', aadhaar: '2345 6789 0123', phone: '9876543210',
  email: 'asha.verma@example.com', dob: '2000-03-14', monthlyIncome: '70000', existingEmi: '12000',
  creditScore: '742', employer: 'Acme Pvt Ltd', employmentType: 'salaried', city: 'Jaipur',
  loanAmount: '500000', tenureMonths: '36',
};

// The server-side pre-check only needs these. Identity fields are not required.
const REQUIRED = ['dob', 'monthlyIncome', 'existingEmi', 'creditScore', 'employmentType', 'city', 'loanAmount', 'tenureMonths'];
const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
const DECISION_TEXT = {
  eligible: 'Eligible', counter_offer: 'Eligible for a lower amount', refer: 'Needs a manual review', declined: 'Not eligible',
};

const ACTION_LABEL = { LOCAL: 'Stays on device', DERIVE: 'Sent as a derived value', REMOTE: 'Sent as entered' };

function useOnlineStatus() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return online;
}

function Field({ def, value, onChange, decision }) {
  const error = validateField(def, value);
  const id = `f-${def.key}`;
  return (
    <div className="field">
      <label htmlFor={id}>
        {def.label}
        {!decision.empty && <span className={`dot ${decision.effective}`} title={`${decision.effective} sensitivity`} />}
      </label>
      {def.type === 'select' ? (
        <select id={id} value={value ?? ''} onChange={(e) => onChange(def.key, e.target.value)}>
          <option value="">Select</option>
          {def.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      ) : (
        <input
          id={id}
          type={def.type}
          value={value ?? ''}
          onChange={(e) => onChange(def.key, e.target.value)}
          autoComplete="off"
          aria-invalid={Boolean(error)}
        />
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

function Decision({ d }) {
  return (
    <li className={`decision ${d.action.toLowerCase()} ${d.escalated ? 'escalated' : ''}`}>
      <div className="decision-head">
        <span className="decision-label">{d.label}</span>
        <span className={`badge ${d.effective}`}>{d.effective}</span>
        <span className={`chip ${d.action.toLowerCase()}`}>{ACTION_LABEL[d.action]}</span>
      </div>
      <p>{d.reason}</p>
      {d.deferred && <p className="queued">Offline. Held until the connection returns.</p>}
    </li>
  );
}

export default function App() {
  const [values, setValues] = useState({});
  const [simulateOffline, setSimulateOffline] = useState(false);
  const realOnline = useOnlineStatus();
  const online = realOnline && !simulateOffline;

  const decisions = useMemo(() => routeAll(values, { online }), [values, online]);
  const summary = useMemo(() => summarize(decisions), [decisions]);
  const shown = decisions.filter((d) => !d.empty);

  const [local, setLocal] = useState(null);
  const [server, setServer] = useState({ status: 'idle' });
  const queued = useRef(null);

  const [events, setEvents] = useState([]);
  const eventId = useRef(0);
  const log = (text, level = 'info') =>
    setEvents((prev) => [...prev, { id: (eventId.current += 1), time: new Date(), text, level }]);

  const clearResults = () => { setLocal(null); setServer({ status: 'idle' }); queued.current = null; };
  const setField = (key, v) => { setValues((prev) => ({ ...prev, [key]: v })); clearResults(); };

  const canCheck = REQUIRED.every((k) => {
    const def = FIELDS.find((f) => f.key === k);
    return values[k] !== undefined && values[k] !== '' && !validateField(def, values[k]);
  });

  const send = async (payload) => {
    setServer({ status: 'loading' });
    log('Sending the derived payload to the server.');
    try {
      const data = await checkEligibility(payload);
      setServer({ status: 'ok', data });
      log(`Server replied: ${data.decision}${data.ratePct ? ` at ${data.ratePct}% p.a.` : ''}. It saw ${data.receivedFields.length} derived fields.`, 'good');
    } catch (err) {
      setServer({ status: 'error', error: err.status ? err.message : 'Could not reach the eligibility server.' });
      log(err.rejected
        ? `Server refused the payload (${err.status}): ${err.message}`
        : 'Could not reach the server. The on-device estimate still applies.', 'bad');
    }
  };

  const runCheck = async () => {
    setServer({ status: 'idle' });
    log('Check started.');
    decisionLines(decisions).forEach((line) => log(line.text, line.level));
    log(summaryLine(summary));
    const result = await runLocalCompute(values, decisions);
    setLocal(result);
    log(`Computed on this device in ${result.ms} ms (Web Worker).`);
    log(payloadLine(result.stats), 'good');
    if (!online) {
      queued.current = result.payload;
      setServer({ status: 'queued' });
      log('Offline: payload held until the connection returns.', 'warn');
      return;
    }
    await send(result.payload);
  };

  // The closing demo beat: show that the server itself refuses a full profile.
  const tryRaw = async () => {
    log('Test: sending the full raw profile to the DataShadow server.', 'warn');
    try {
      const data = await checkEligibility(buildTraditionalPayload(values));
      log(`The server accepted the raw profile (${data.decision}). It should not have.`, 'bad');
      return { accepted: true, message: 'The server accepted the raw profile.' };
    } catch (err) {
      if (err.rejected) {
        log(`Server refused the raw profile (${err.status}): ${err.message}`, 'good');
        return { accepted: false, status: err.status, message: err.message };
      }
      log('Could not reach the server for the raw-profile test.', 'bad');
      return { accepted: false, unreachable: true, message: 'Could not reach the eligibility server.' };
    }
  };

  // Note connectivity changes in the log.
  const prevOnline = useRef(online);
  useEffect(() => {
    if (prevOnline.current === online) return;
    prevOnline.current = online;
    log(online ? 'Connection restored.' : 'Connection lost. Local computing continues, server requests are held.', online ? 'good' : 'warn');
  }, [online]);

  // When the connection returns, send the held payload.
  useEffect(() => {
    if (online && queued.current) {
      const payload = queued.current;
      queued.current = null;
      send(payload);
    }
  }, [online]);

  return (
    <div className="page">
       <Hero />

      <section className="strip" aria-label="Summary">
        <div><strong>{summary.filled}</strong> fields entered</div>
        <div><strong>{summary.local}</strong> stay on this device</div>
        <div><strong>{summary.derived}</strong> sent as derived values</div>
        <div><strong>{summary.remote}</strong> sent as entered</div>
        <label className="toggle">
          <input type="checkbox" checked={simulateOffline} onChange={(e) => setSimulateOffline(e.target.checked)} />
          Simulate offline
        </label>
        <div className={online ? 'net on' : 'net off'}>{online ? 'Online' : 'Offline'}</div>
      </section>

      <main className="grid">
        <section className="panel">
          <div className="panel-head">
            <h2>Applicant details</h2>
            <div className="actions">
              <button type="button" onClick={() => { setValues(SAMPLE); clearResults(); }}>Fill sample data</button>
              <button type="button" className="ghost" onClick={() => { setValues({}); clearResults(); }}>Clear</button>
            </div>
          </div>
          <div className="fields">
            {FIELDS.map((def) => (
              <Field key={def.key} def={def} value={values[def.key]} onChange={setField}
                decision={decisions.find((d) => d.key === def.key)} />
            ))}
          </div>
          <div className="submit">
            <button type="button" disabled={!canCheck} onClick={runCheck}>Check eligibility</button>
            {!canCheck && <span className="hint">Needs date of birth, income, EMIs, credit score, employment type, city, loan amount and tenure. Name, PAN, Aadhaar, phone and email are not needed.</span>}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>Privacy engine</h2>
            <span className="hint">Updates as you type</span>
          </div>
          {shown.length === 0 ? (
            <p className="empty">Start typing, or fill the sample data. Each field is classified and routed as you enter it.</p>
          ) : (
            <ul className="decisions">{shown.map((d) => <Decision key={d.key} d={d} />)}</ul>
          )}
        </section>
      </main>

      <ShadowPanel values={values} decisions={decisions} onTryRaw={tryRaw} />

      <ComputationPlan online={online} />

      <WhatIf values={values} />

      {local && (
        <section className="results" aria-label="Results">
          <div className="panel">
            <h2>Computed on your device</h2>
            {local.assessment && (
              <dl>
                <dt>Estimated EMI</dt><dd>{inr(local.assessment.proposedEmi)} <small>at {local.assessment.assumedRate}% (indicative)</small></dd>
                <dt>Obligations after this loan</dt><dd>{Math.round(local.assessment.foir * 100)}% of income</dd>
                <dt>Risk score</dt><dd>{local.assessment.riskScore}</dd>
                <dt>On-device view</dt><dd>{local.assessment.verdict}</dd>
              </dl>
            )}
            <p className="hint">Calculated in a Web Worker in {local.ms} ms. Your exact income, EMIs and credit score stayed here.</p>
          </div>

          <div className="panel">
            <h2>Sent to the server</h2>
            <pre>{JSON.stringify(local.payload, null, 2)}</pre>
            <p className="hint">
              {local.stats.sentFields} fields, {local.stats.sentBytes} bytes, instead of {local.stats.rawFields} fields, {local.stats.rawBytes} bytes.
              {' '}<strong>{local.stats.reductionPct}% less data.</strong>
            </p>
          </div>

          <div className="panel">
            <h2>Server response</h2>
            {server.status === 'loading' && <p className="hint">Checking…</p>}
            {server.status === 'queued' && <p className="queued">You are offline. The check above is an on-device estimate. The server check will run when you reconnect.</p>}
            {server.status === 'error' && <p className="error">{server.error} The on-device estimate above still applies.</p>}
            {server.status === 'ok' && (
              <>
                <p className={`verdict ${server.data.decision}`}>{DECISION_TEXT[server.data.decision]}</p>
                {server.data.approvedAmount && (
                  <dl>
                    <dt>Amount</dt><dd>{inr(server.data.approvedAmount)}</dd>
                    <dt>Rate</dt><dd>{server.data.ratePct}% p.a.</dd>
                    <dt>EMI</dt><dd>{inr(server.data.emi)} / month</dd>
                  </dl>
                )}
                <ul className="reasons">{server.data.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
                <p className="hint">The server received {server.data.receivedFields.length} derived fields. No name, PAN, income or credit score.</p>
              </>
            )}
          </div>
        </section>
      )}

      <FinalAnswer values={values} server={server} />

      <EventLog events={events} onClear={() => setEvents([])} />

      <footer className="site-footer">
        <span>{PROJECT.name} &middot; {PROJECT.event}</span>
        <a href={PROJECT.repoUrl} target="_blank" rel="noreferrer">Source on GitHub</a>
      </footer>
    </div>
  );
}