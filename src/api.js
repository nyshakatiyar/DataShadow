// Counts every request made to the server, so the UI can show that sliding the what-if control makes none.
let requestCount = 0;
export const getRequestCount = () => requestCount;

export async function checkEligibility(payload) {
  requestCount += 1;
  const res = await fetch('/api/eligibility', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => null);
    if (!res.ok) {
    const message = data?.detail?.message;
    const err = new Error(message ?? 'Could not reach the eligibility server.');
    err.status = res.status;
    err.rejected = Boolean(message); // true when the server answered and refused
    throw err;
  }
  return data;
}