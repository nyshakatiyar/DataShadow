import { assess } from '../engine/compute.js';
import { buildPayload, payloadStats } from '../engine/payload.js';

self.onmessage = (e) => {
  const { id, values, decisions } = e.data;
  const t0 = performance.now();
  const assessment = assess(values);
  const payload = buildPayload(values, decisions, new Date(), assessment);
  const stats = payloadStats(values, payload);
  self.postMessage({ id, assessment, payload, stats, ms: Math.max(1, Math.round(performance.now() - t0)) });
};