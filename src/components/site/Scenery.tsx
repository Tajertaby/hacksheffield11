// Decorative scenery at the edges of the screen: a softly glowing sun in the top corner and walls
// of grass rising along both sides. It sits behind everything (z-index -1), ignores the pointer, is
// hidden from screen readers, and globals.css only shows it where the page leaves wide margins
// (not on phones or tablets, and never in high contrast).
//
// It aims to look natural rather than drawn: hundreds of thin blades, each darker at the root and
// lighter at the tip, a hazy back row for depth, seed heads, and a sun that glows instead of
// having cartoon rays.

const H = 700;
const W = 160;

/** Small seeded random generator, so the grass is the same on every render (no hydration drift). */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One curved, tapering blade of grass from the ground, bending towards the page. */
function blade(x: number, width: number, height: number, lean: number) {
  const y = H - height;
  return (
    `M${x - width / 2} ${H}` +
    `C${x - width / 3} ${H - height * 0.4} ${x + lean * 0.5 - width / 6} ${H - height * 0.8} ${x + lean} ${y}` +
    `C${x + lean * 0.5 + width / 5} ${H - height * 0.75} ${x + width / 3} ${H - height * 0.35} ${x + width / 2} ${H}Z`
  );
}

type Layer = { id: string; blades: { d: string; tone: number }[]; heads: [number, number, number][] };

// Four rows: hazy and tall at the back, deep and short at the front, so the wall has depth.
const LAYERS: Layer[] = (() => {
  const rand = seeded(23);
  const row = (id: string, count: number, maxX: number, minH: number, maxH: number, heads: number): Layer => {
    const blades = Array.from({ length: count }, () => {
      const x = rand() * maxX;
      // Taller near the outer edge, shorter towards the page, so the wall slopes down inwards.
      const edge = 1 - x / W;
      const h = minH + (maxH - minH) * (0.3 + 0.7 * edge) * (0.55 + rand() * 0.45);
      return { d: blade(x, 3 + rand() * 6, h, 6 + rand() * 34), tone: rand() };
    });
    // A few oat-like seed heads near the top of the tall outer grass: [x, y, length].
    return {
      id,
      blades,
      heads: Array.from({ length: heads }, () => {
        const x = 8 + rand() * (maxX * 0.6);
        return [x, H - maxH * (0.75 + rand() * 0.2), 8 + rand() * 10] as [number, number, number];
      }),
    };
  };
  return [
    row("haze", 70, 90, 300, 660, 4),
    row("back", 90, 110, 220, 520, 3),
    row("mid", 100, 140, 140, 380, 0),
    row("front", 80, 160, 70, 230, 0),
  ];
})();

// Per-row colours: root (shadowed) to tip (sunlit). The back rows are paler, like distant grass.
const TONES: Record<string, [string, string, string]> = {
  haze: ["#9dbb98", "#b9d0ae", "#c9dbbd"],
  back: ["#5f8e62", "#86ad78", "#a3c28d"],
  mid: ["#3e6e47", "#5e9156", "#86b06a"],
  front: ["#21452b", "#336b3c", "#4f8a45"],
};

/** A fern frond: a curved stem with paired leaflets that shrink towards the tip. */
function Fern({ x, height, lean }: { x: number; height: number; lean: number }) {
  const leaflets = Array.from({ length: 11 }, (_, i) => {
    const t = (i + 1) / 12;
    const px = x + lean * t * t;
    const py = H - height * t;
    const size = 28 * (1 - t) + 5;
    return (
      <g key={i}>
        <path
          d={`M${px} ${py} q${size * 0.5} ${-size * 0.15} ${size} ${-size * 0.55} q${-size * 0.5} ${size * 0.05} ${-size} ${size * 0.55}z`}
        />
        <path
          d={`M${px} ${py} q${-size * 0.45} ${-size * 0.2} ${-size * 0.9} ${-size * 0.6} q${size * 0.45} ${size * 0.1} ${size * 0.9} ${size * 0.6}z`}
        />
      </g>
    );
  });
  return (
    <g fill="#3d6b4b" stroke="#2f5a3a" strokeWidth="0.6">
      <path
        d={`M${x} ${H} Q${x + lean * 0.3} ${H - height * 0.5} ${x + lean} ${H - height}`}
        strokeWidth="2.2"
        fill="none"
      />
      {leaflets}
    </g>
  );
}

function GrassWall({ side }: { side: "left" | "right" }) {
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMinYMax meet"
      className={`fixed bottom-0 h-[74vh] w-[160px] ${side === "left" ? "left-0" : "right-0 -scale-x-100"}`}
    >
      <defs>
        {Object.entries(TONES).map(([id, [root, mid, tip]]) => (
          <linearGradient key={id} id={`grass-${id}`} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor={root} />
            <stop offset="55%" stopColor={mid} />
            <stop offset="100%" stopColor={tip} />
          </linearGradient>
        ))}
        <filter id="grass-haze">
          <feGaussianBlur stdDeviation="1.4" />
        </filter>
        {/* Shade pooling at the roots, where the light doesn't reach. */}
        <linearGradient id="grass-ground-shade" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#1b3522" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#1b3522" stopOpacity="0" />
        </linearGradient>
      </defs>
      {LAYERS.map((l, i) => (
        <g
          key={l.id}
          fill={`url(#grass-${l.id})`}
          className="grass-sway"
          style={{ animationDelay: `${-i * 1.7}s`, animationDuration: `${7 + i}s` }}
          filter={l.id === "haze" ? "url(#grass-haze)" : undefined}
          opacity={l.id === "haze" ? 0.85 : 1}
        >
          {l.blades.map((b, j) => (
            <path key={j} d={b.d} opacity={0.82 + b.tone * 0.18} />
          ))}
          {l.heads.map(([x, y, len], k) => (
            <g key={k} fill="#c9b98a" stroke="#a7976a" strokeWidth="0.5">
              <path d={`M${x - 6} ${H} Q${x - 4} ${(H + y) / 2} ${x} ${y + len}`} fill="none" strokeWidth="1.2" />
              {Array.from({ length: 6 }, (_, s) => (
                <ellipse
                  key={s}
                  cx={x + (s % 2 ? 2.5 : -2.5)}
                  cy={y + s * (len / 6)}
                  rx="1.6"
                  ry="3.4"
                  transform={`rotate(${s % 2 ? 25 : -25} ${x} ${y + s * (len / 6)})`}
                />
              ))}
            </g>
          ))}
          {l.id === "mid" && <Fern x={30} height={340} lean={50} />}
          {l.id === "front" && <Fern x={14} height={220} lean={40} />}
        </g>
      ))}
      <rect x="0" y={H - 90} width={W} height="90" fill="url(#grass-ground-shade)" />
    </svg>
  );
}

function Sun() {
  return (
    <svg viewBox="-150 -150 300 300" className="fixed top-[3rem] -right-24 h-80 w-80">
      <defs>
        {/* Wide atmospheric bloom, then a hot inner glow, then the white-gold disc. */}
        <radialGradient id="scenery-sun-bloom">
          <stop offset="0%" stopColor="#fff3c4" stopOpacity="0.9" />
          <stop offset="25%" stopColor="#ffe08a" stopOpacity="0.45" />
          <stop offset="60%" stopColor="#f6c75a" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#f6c75a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="scenery-sun-disc" cx="45%" cy="42%">
          <stop offset="0%" stopColor="#fffef6" />
          <stop offset="55%" stopColor="#fff4c8" />
          <stop offset="100%" stopColor="#ffe08e" />
        </radialGradient>
        <linearGradient id="scenery-sun-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff2c0" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#fff2c0" stopOpacity="0" />
        </linearGradient>
        <filter id="scenery-sun-soft" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.5" />
        </filter>
      </defs>
      <circle r="150" fill="url(#scenery-sun-bloom)" className="sun-glow" />
      {/* Faint, uneven light beams, softly blurred, turning very slowly. */}
      <g className="sun-rays" filter="url(#scenery-sun-soft)">
        {[0, 27, 61, 98, 133, 166, 204, 238, 271, 309, 337].map((a, i) => (
          <path
            key={a}
            d={`M-${3 + (i % 3)} 34 L0 ${110 + (i % 4) * 14} L${3 + (i % 3)} 34Z`}
            fill="url(#scenery-sun-beam)"
            transform={`rotate(${a})`}
            opacity={0.5 + (i % 3) * 0.2}
          />
        ))}
      </g>
      <circle r="40" fill="#fff6d0" opacity="0.6" filter="url(#scenery-sun-soft)" />
      <circle r="33" fill="url(#scenery-sun-disc)" />
    </svg>
  );
}

/** The sun and both grass walls, behind the page content. */
export default function Scenery() {
  return (
    <div aria-hidden className="scenery pointer-events-none fixed inset-0 -z-10">
      <Sun />
      <GrassWall side="left" />
      <GrassWall side="right" />
    </div>
  );
}
