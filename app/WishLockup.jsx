// The Wished wordmark: "WISHED" in italic Georgia with the gold four-point star over the W.
// One component, used by every page header, so the brand looks the same everywhere.
// The standalone W mark lives in the favicon and avatar instead.
export default function WishLockup({ height = 28, dark = false, className = '' }) {
  const color = dark ? '#f4f1ea' : '#9a7b2e';
  const starColor = dark ? '#c9a94e' : '#9a7b2e';
  return (
    <svg height={height} viewBox="-6 -74 410 92" role="img" aria-label="Wished" className={className} style={{ display: 'block', overflow: 'visible' }}>
      <text x="0" y="0" fontFamily="Georgia, serif" fontStyle="italic" fontWeight="500" fontSize="64" letterSpacing="6" fill={color}>WISHED</text>
      <path d="M0,-9 L2.2,-2.2 L9,0 L2.2,2.2 L0,9 L-2.2,2.2 L-9,0 L-2.2,-2.2 Z" fill={starColor} transform="translate(50,-60) scale(1.6)" />
    </svg>
  );
}
