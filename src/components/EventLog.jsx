import { useEffect, useRef } from 'react';

const time = (d) => d.toLocaleTimeString('en-GB');

// Timestamped record of decisions, network changes and server replies.
export default function EventLog({ events, onClear }) {
  const box = useRef(null);

  // Keep the newest line in view.
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [events]);

  return (
    <section className="panel eventlog" aria-label="Event log">
      <div className="panel-head">
        <h2>Event log</h2>
        <button type="button" className="ghost" onClick={onClear} disabled={events.length === 0}>Clear log</button>
      </div>
      {events.length === 0 ? (
        <p className="empty">Decisions, network changes and server replies appear here as you use the app.</p>
      ) : (
        <ol className="events" ref={box}>
          {events.map((e) => (
            <li key={e.id} className={`event ${e.level}`}>
              <time>{time(e.time)}</time>
              <span>{e.text}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}