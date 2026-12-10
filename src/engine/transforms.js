// Privacy-preserving transforms: turn an exact value into a coarse band the server can use.
// The band labels are a contract with the backend (backend/main.py). Change both together.

export function ageFromDob(dob, now = new Date()) {
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1;
  return age;
}

export function ageBand(dob, now) {
  const a = ageFromDob(dob, now);
  if (a === null) return null;
  if (a < 18) return 'under-18';
  if (a < 25) return '18-24';
  if (a < 30) return '25-29';
  if (a < 35) return '30-34';
  if (a < 45) return '35-44';
  if (a < 60) return '45-59';
  return '60+';
}

export function incomeBand(monthly) {
  if (!Number.isFinite(monthly)) return null;
  if (monthly < 25000) return '<25k';
  if (monthly < 50000) return '25-50k';
  if (monthly < 75000) return '50-75k';
  if (monthly < 100000) return '75k-1L';
  if (monthly < 200000) return '1-2L';
  return '2L+';
}

// ratio = existing EMIs / monthly income
export function dtiBand(ratio) {
  if (!Number.isFinite(ratio)) return null;
  if (ratio < 0.1) return '<10%';
  if (ratio < 0.2) return '10-20%';
  if (ratio < 0.3) return '20-30%';
  if (ratio < 0.4) return '30-40%';
  return '40%+';
}

export function creditBand(score) {
  if (!Number.isFinite(score)) return null;
  if (score < 650) return '<650';
  if (score < 700) return '650-700';
  if (score < 750) return '700-750';
  if (score < 800) return '750-800';
  return '800+';
}

const CITY_TO_STATE = {
  jaipur: 'RJ', udaipur: 'RJ', jodhpur: 'RJ', kota: 'RJ',
  delhi: 'DL', 'new delhi': 'DL',
  mumbai: 'MH', pune: 'MH', nagpur: 'MH',
  bengaluru: 'KA', bangalore: 'KA', mysuru: 'KA',
  hyderabad: 'TG', chennai: 'TN', coimbatore: 'TN', kolkata: 'WB',
  ahmedabad: 'GJ', surat: 'GJ',
  lucknow: 'UP', noida: 'UP', kanpur: 'UP', varanasi: 'UP',
  gurugram: 'HR', gurgaon: 'HR', faridabad: 'HR',
  chandigarh: 'CH', ludhiana: 'PB', amritsar: 'PB',
  patna: 'BR', bhopal: 'MP', indore: 'MP',
  kochi: 'KL', thiruvananthapuram: 'KL',
  visakhapatnam: 'AP', bhubaneswar: 'OD', guwahati: 'AS', dehradun: 'UK',
};

// City is generalised to a state code. Unknown cities become 'OTHER' rather than being sent.
export function regionCode(city) {
  return CITY_TO_STATE[String(city ?? '').trim().toLowerCase()] ?? 'OTHER';
}