// The sky behind the app: a gradient sky, soft clouds, a drawn meadow and a few soap bubbles
// that drift upward. It is decoration only, so it is hidden from assistive technology and
// takes no pointer events. Reduced motion holds the bubbles still.

const BUBBLES = [
  { left: '8%', size: 46, rise: '42s', delay: '-6s', sway: '28px', rest: '62%' },
  { left: '22%', size: 18, rise: '30s', delay: '-18s', sway: '-16px', rest: '38%' },
  { left: '41%', size: 30, rise: '48s', delay: '-30s', sway: '22px', rest: '20%' },
  { left: '58%', size: 14, rise: '26s', delay: '-4s', sway: '-12px', rest: '70%' },
  { left: '71%', size: 58, rise: '54s', delay: '-22s', sway: '-30px', rest: '30%' },
  { left: '86%', size: 22, rise: '34s', delay: '-12s', sway: '18px', rest: '52%' },
  { left: '94%', size: 34, rise: '46s', delay: '-38s', sway: '-20px', rest: '14%' }
] as const;

export function SkyBackdrop() {
  return (
    <div className="jk-sky" aria-hidden="true">
      <span
        className="jk-sky-cloud"
        style={{ width: '42vw', height: '16vh', top: '9%', left: '-6%', background: 'var(--cloud)' }}
      />
      <span
        className="jk-sky-cloud"
        style={{ width: '30vw', height: '12vh', top: '18%', right: '4%', background: 'var(--cloud-blush)' }}
      />
      <span
        className="jk-sky-cloud"
        style={{ width: '36vw', height: '14vh', top: '44%', left: '30%', background: 'var(--cloud-lilac)', opacity: 0.5 }}
      />

      <svg className="jk-sky-hill" viewBox="0 0 1440 300" preserveAspectRatio="none">
        <defs>
          <linearGradient id="jk-hill-far" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--meadow-far)" />
            <stop offset="1" stopColor="var(--meadow-near)" />
          </linearGradient>
          <linearGradient id="jk-hill-near" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--meadow-far)" stopOpacity="0.95" />
            <stop offset="0.55" stopColor="var(--meadow-near)" />
            <stop offset="1" stopColor="var(--meadow-near)" />
          </linearGradient>
          <linearGradient id="jk-hill-sheen" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.45" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 150 C 260 70, 520 70, 780 130 S 1240 200, 1440 110 L1440 300 L0 300 Z" fill="url(#jk-hill-far)" opacity="0.7" />
        <path d="M0 210 C 300 120, 700 110, 1000 170 S 1340 230, 1440 190 L1440 300 L0 300 Z" fill="url(#jk-hill-near)" />
        <path d="M0 210 C 300 120, 700 110, 1000 170 S 1340 230, 1440 190 L1440 230 C 1300 250, 1000 200, 700 170 S 250 190, 0 250 Z" fill="url(#jk-hill-sheen)" />
      </svg>

      {BUBBLES.map((b) => (
        <span
          key={b.left}
          className="jk-bubble"
          style={
            {
              left: b.left,
              width: b.size,
              height: b.size,
              '--rise': b.rise,
              '--delay': b.delay,
              '--sway': b.sway,
              '--rest': b.rest
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
