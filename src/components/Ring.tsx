/** Хромоване кільце — єдина прикраса сайту. Стоїть на місці: фільтри в русі гальмують телефони. */
export function Ring() {
  return (
    <svg viewBox="0 0 400 400" aria-hidden="true" className="ring">
      <defs>
        <linearGradient id="ring-body" x1="0" y1="0" x2=".25" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".2" stopColor="#b9bec8" />
          <stop offset=".38" stopColor="#f6f7fa" />
          <stop offset=".5" stopColor="#23262d" />
          <stop offset=".56" stopColor="#6d7380" />
          <stop offset=".74" stopColor="#eef0f4" />
          <stop offset="1" stopColor="#8b919d" />
        </linearGradient>
        <linearGradient id="ring-core" x1="1" y1="0" x2=".6" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".3" stopColor="#3a3e48" />
          <stop offset=".46" stopColor="#ffffff" />
          <stop offset=".7" stopColor="#a5b4ff" />
          <stop offset="1" stopColor="#ffffff" />
        </linearGradient>
        <filter id="ring-soft" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>
      <g transform="rotate(-18 200 200)" fill="none">
        <ellipse cx="200" cy="200" rx="150" ry="118" stroke="url(#ring-body)" strokeWidth="62" />
        <ellipse cx="200" cy="200" rx="150" ry="118" stroke="url(#ring-core)" strokeWidth="26" filter="url(#ring-soft)" />
        <ellipse cx="197" cy="194" rx="164" ry="131" stroke="#ffffff" strokeWidth="4" strokeDasharray="150 700" strokeDashoffset="-560" strokeLinecap="round" />
      </g>
    </svg>
  );
}
