// Field schema: the single source of truth for what each field is,
// how sensitive it is, and what the server is allowed to learn from it.

export const SENSITIVITY = Object.freeze({ HIGH: 'high', MEDIUM: 'medium', LOW: 'low' });
export const ACTION = Object.freeze({ LOCAL: 'LOCAL', DERIVE: 'DERIVE', REMOTE: 'REMOTE' });

// serverNeed: what the lending server actually needs from this field
//   'none'    -> nothing. The value never leaves the device.
//   'derived' -> only a derived representation (band, ratio, flag). `derive` names the transform (built on Day 2).
//   'raw'     -> the value itself, as entered (low sensitivity only).
export const FIELDS = [
  { key: 'name',           label: 'Full name',       type: 'text',   sensitivity: 'high',   serverNeed: 'none' },
  { key: 'pan',            label: 'PAN',             type: 'text',   sensitivity: 'high',   serverNeed: 'none' },
  { key: 'aadhaar',        label: 'Aadhaar',         type: 'text',   sensitivity: 'high',   serverNeed: 'none' },
  { key: 'phone',          label: 'Mobile number',   type: 'tel',    sensitivity: 'high',   serverNeed: 'none' },
  { key: 'email',          label: 'Email',           type: 'email',  sensitivity: 'high',   serverNeed: 'none' },
  { key: 'dob',            label: 'Date of birth',   type: 'date',   sensitivity: 'medium', serverNeed: 'derived', derive: 'age band' },
  { key: 'monthlyIncome',  label: 'Monthly income (₹)', type: 'number', sensitivity: 'medium', serverNeed: 'derived', derive: 'income band' },
  { key: 'existingEmi',    label: 'Existing EMIs (₹/month)', type: 'number', sensitivity: 'medium', serverNeed: 'derived', derive: 'debt-to-income band' },
  { key: 'creditScore',    label: 'Credit score',    type: 'number', sensitivity: 'medium', serverNeed: 'derived', derive: 'credit band' },
  { key: 'employer',       label: 'Employer',        type: 'text',   sensitivity: 'medium', serverNeed: 'none' },
  { key: 'employmentType', label: 'Employment type', type: 'select', sensitivity: 'low',    serverNeed: 'raw',
    options: [['salaried', 'Salaried'], ['self-employed', 'Self-employed']] },
  { key: 'city',           label: 'City',            type: 'text',   sensitivity: 'medium', serverNeed: 'derived', derive: 'region code' },
  { key: 'loanAmount',     label: 'Loan amount (₹)', type: 'number', sensitivity: 'low',    serverNeed: 'raw' },
  { key: 'tenureMonths',   label: 'Tenure (months)', type: 'number', sensitivity: 'low',    serverNeed: 'raw' },
];

export const FIELD_BY_KEY = Object.fromEntries(FIELDS.map((f) => [f.key, f]));
