// Small shared pieces of the interface

export function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5fd4ff" />
          <stop offset="1" stopColor="#a78bfa" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="6" fill="url(#logo-g)" />
      <ellipse cx="16" cy="16" rx="14" ry="5.5" fill="none" stroke="url(#logo-g)" strokeWidth="2" transform="rotate(-25 16 16)" />
    </svg>
  );
}

// A round badge with a pilot's initials in their colour
export function Emblem({ name, color, small }: { name: string; color: string; small?: boolean }) {
  const initials = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <span className={`emblem ${small ? 'small' : ''}`} style={{ '--tint': color } as React.CSSProperties}>
      {initials}
    </span>
  );
}

export function StatBar({ label, value, text, muted }: { label: string; value: number; text: string; muted?: boolean }) {
  return (
    <div className="stat-bar">
      <span className="stat-label">{label}</span>
      <span className="stat-track"><span className={`stat-fill ${muted ? 'muted-fill' : ''}`} style={{ width: `${Math.max(3, Math.min(1, value) * 100)}%` }} /></span>
      <span className="stat-value">{text}</span>
    </div>
  );
}
