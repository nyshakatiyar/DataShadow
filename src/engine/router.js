// Execution router: decides, per field, whether it stays LOCAL,
// is DERIVEd into a privacy-preserving representation, or goes REMOTE as entered.
// Every decision carries a human-readable reason (this feeds the decision log).

import { ACTION, FIELDS } from './schema.js';
import { classifyField } from './classifier.js';

export function routeField(def, value, ctx = { online: true }) {
  const c = classifyField(def, value);
  const empty = value === undefined || value === '';
  let action;
  let reason;

  if (c.escalated) {
    const types = [...new Set(c.detected.map((d) => d.type))].join(', ');
    action = ACTION.LOCAL;
    reason = `Found a ${types} pattern in "${def.label}". Treated as high sensitivity and blocked from transmission.`;
  } else if (def.serverNeed === 'none') {
    action = ACTION.LOCAL;
    reason = c.effective === 'high'
      ? 'High sensitivity, and the server does not need it.'
      : 'The server does not need it.';
  } else if (def.serverNeed === 'derived') {
    action = ACTION.DERIVE;
    reason = `Server needs only the ${def.derive}, not the exact value.`;
  } else if (c.effective === 'high') {
    // Safety rule: a high-sensitivity value is never sent raw, whatever the schema says.
    action = ACTION.LOCAL;
    reason = 'High sensitivity values are never sent as entered.';
  } else {
    action = ACTION.REMOTE;
    reason = 'Low sensitivity. Sent as entered.';
  }

  // Offline: anything that would leave the device is held until the connection returns.
  const deferred = !ctx.online && action !== ACTION.LOCAL;

  return { key: def.key, label: def.label, empty, ...c, action, reason, deferred };
}

export function routeAll(values, ctx = { online: true }) {
  return FIELDS.map((def) => routeField(def, values[def.key], ctx));
}

export function summarize(decisions) {
  const filled = decisions.filter((d) => !d.empty);
  const count = (action) => filled.filter((d) => d.action === action).length;
  return {
    filled: filled.length,
    local: count(ACTION.LOCAL),
    derived: count(ACTION.DERIVE),
    remote: count(ACTION.REMOTE),
    escalated: filled.filter((d) => d.escalated).length,
    queued: filled.filter((d) => d.deferred).length,
  };
}
