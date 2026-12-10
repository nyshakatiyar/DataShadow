// Plain-English lines for the event log. Pure functions, so they can be tested without a browser.

const PHRASE = { LOCAL: 'stays on this device', DERIVE: 'sent as a derived value', REMOTE: 'sent as entered' };

// One line per filled field: what the router decided, and why.
export function decisionLines(decisions) {
  return decisions
    .filter((d) => !d.empty)
    .map((d) => ({
      level: d.escalated ? 'warn' : 'info',
      text: `${d.label} ${PHRASE[d.action]}. ${d.reason}${d.deferred ? ' Held while offline.' : ''}`,
    }));
}

export function summaryLine(summary) {
  const base = `Classified ${summary.filled} fields: ${summary.local} stay on this device, ${summary.derived} derived, ${summary.remote} sent as entered.`;
  return summary.escalated ? `${base} ${summary.escalated} blocked after personal data turned up in the wrong field.` : base;
}

export function payloadLine(stats) {
  return `Payload built: ${stats.sentFields} fields, ${stats.sentBytes} bytes, instead of ${stats.rawFields} fields, ${stats.rawBytes} bytes (${stats.reductionPct}% less).`;
}