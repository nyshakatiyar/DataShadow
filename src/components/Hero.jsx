import { PROJECT } from '../config.js';

// Each lane is one field. Identity details try to leave and are turned back at the trust boundary;
// exact values are turned into bands on the device, and only the band crosses.
const LANES = [
  { kind: 'blocked', from: 'Full name', packet: '••••••' },
  { kind: 'blocked', from: 'PAN', packet: '••••••' },
  { kind: 'blocked', from: 'Aadhaar', packet: '••••••' },
  { kind: 'sent', from: 'Income', packet: '50-75k' },
  { kind: 'sent', from: 'Credit score', packet: '700-750' },
  { kind: 'sent', from: 'City', packet: 'RJ' },
];

export default function Hero() {
  return (
    <header className="hero">
      <p className="eyebrow">{PROJECT.event}</p>
      <h1>{PROJECT.name}</h1>
      <p className="tagline">Check loan eligibility without handing over your profile.</p>

      <div className="scene" role="img" aria-label="Identity details stay on your device. Exact values become bands on the device, and only the bands reach the server.">
        <div className="scene-head" aria-hidden="true">
          <span>Your device</span>
          <span className="mid">Trust boundary</span>
          <span>Server</span>
        </div>
        {LANES.map((lane, i) => (
          <div key={lane.from} className={`lane ${lane.kind}`} style={{ '--i': i }} aria-hidden="true">
            <span className="cell from">{lane.from}</span>
            <div className="track"><span className="packet">{lane.packet}</span></div>
            <span className="cell to">{lane.kind === 'sent' ? lane.packet : 'never leaves'}</span>
          </div>
        ))}
      </div>
    </header>
  );
}