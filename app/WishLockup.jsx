// The Wished wordmark: "Wished" in Fraunces italic (self-hosted, see layout.jsx) with the gold
// twinkle star top right. One component for every page header and the printed plan.
// `height` sets the size in px (roughly the cap-to-baseline height of the word).
export default function WishLockup({ height = 28, dark = false, className = '' }) {
  const ink = dark ? '#fbf7ee' : '#8a642b';
  const star = dark ? '#e0bd79' : '#a57736';
  const size = Math.round(height * 1.05);
  return (
    <span role="img" aria-label="Wished" className={className}
      style={{ display: 'inline-flex', alignItems: 'flex-start', lineHeight: 1, whiteSpace: 'nowrap' }}>
      <span aria-hidden="true" style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic', fontWeight: 600, fontSize: `${size}px`, letterSpacing: '-0.06em', color: ink, paddingRight: '0.04em' }}>
        Wished
      </span>
      <svg aria-hidden="true" width={Math.round(size * 0.42)} height={Math.round(size * 0.42)} viewBox="-8 -8 16 16"
        style={{ marginTop: `${Math.round(-size * 0.08)}px`, marginLeft: `${Math.round(size * 0.02)}px`, flexShrink: 0 }}>
        <path d="M0,-7.6 C1.52,-1.52 1.52,-1.52 5.47,0 C1.52,1.52 1.52,1.52 0,7.6 C-1.52,1.52 -1.52,1.52 -5.47,0 C-1.52,-1.52 -1.52,-1.52 0,-7.6 Z" fill={star} />
      </svg>
    </span>
  );
}
