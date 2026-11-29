// Decorative scenery at the edges of the screen: a softly glowing sun in the top corner and walls
// of grass rising along both sides. It sits behind everything (z-index -1), ignores the pointer, is
// hidden from screen readers, and globals.css only shows it where the page leaves wide margins
// (not on phones, tablets or the Leaderboards page, and never in high contrast).

const H = 700;
const W = 150;

/** Small seeded random generator, so the grass is the same on every render (no hydration drift). */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One curved, tapering blade of grass from the ground, leaning towards the page. */
function blade(x: number, width: number, height: number, lean: number) {
  const y = H - height;
  return (
    `M${x - width / 2} ${H}` +
    `Q${x - width / 4 + lean * 0.35} ${H - height * 0.55} ${x + lean} ${y}` +
    `Q${x + width / 4 + lean * 0.3} ${H - height * 0.5} ${x + width / 2} ${H}Z`
  );
}

// Three layers: pale and tall at the back, deep meadow green and short at the front.
const LAYERS = (() => {
  const rand = seeded(23);
  const layer = (count: number, maxX: number, minH: number, maxH: number) =>
    Array.from({ length: count }, () => {
      const x = rand() * maxX;
      // Taller near the outer edge, shorter towards the page, so the wall slopes down inwards.
      const edge = 1 - x / W;
      return blade(
        x,
        7 + rand() * 9,
        minH + (maxH - minH) * (0.35 + 0.65 * edge) * (0.6 + rand() * 0.4),
        10 + rand() * 26,
      );
    });
  return [
    { fill: "#7fa87e", delay: "0s", blades: layer(26, 80, 260, 640) },
    { fill: "#4a7c59", delay: "-2.5s", blades: layer(30, 115, 170, 470) },
    { fill: "#2d5a3c", delay: "-5s", blades: layer(26, 140, 90, 300) },
  ];
})();

/** A fern frond: a curved stem with paired leaflets that shrink towards the tip. */
function Fern({ x, height, lean }: { x: number; height: number; lean: number }) {
  const leaflets = Array.from({ length: 9 }, (_, i) => {
    const t = (i + 1) / 10;
    const px = x + lean * t * t;
    const py = H - height * t;
    const size = 26 * (1 - t) + 6;
    return (
      <g key={i}>
        <path d={`M${px} ${py} q${size * 0.6} ${-size * 0.5} ${size} ${-size * 0.15}`} />
        <path d={`M${px} ${py} q${-size * 0.5} ${-size * 0.55} ${-size * 0.85} ${-size * 0.3}`} />
      </g>
    );
  });
  return (
    <g stroke="#3d6b4b" strokeWidth="3" strokeLinecap="round" fill="none">
      <path d={`M${x} ${H} Q${x + lean * 0.3} ${H - height * 0.5} ${x + lean} ${H - height}`} strokeWidth="2.5" />
      {leaflets}
    </g>
  );
}

function GrassWall({ side }: { side: "left" | "right" }) {
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMinYMax meet"
      className={`fixed bottom-0 h-[72vh] w-[150px] ${side === "left" ? "left-0" : "right-0 -scale-x-100"}`}
    >
      {LAYERS.map((l, i) => (
        <g key={i} fill={l.fill} className="grass-sway" style={{ animationDelay: l.delay }}>
          {l.blades.map((d, j) => (
            <path key={j} d={d} />
          ))}
          {i === 1 && <Fern x={28} height={330} lean={46} />}
          {i === 2 && <Fern x={12} height={210} lean={38} />}
        </g>
      ))}
    </svg>
  );
}

function Sun() {
  return (
    <svg viewBox="-100 -100 200 200" className="fixed top-[4.25rem] -right-14 h-56 w-56">
      <defs>
        <radialGradient id="scenery-sun-glow">
          <stop offset="0%" stopColor="#ffe9a8" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#f5c95c" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#f5c95c" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="scenery-sun-core" cx="40%" cy="38%">
          <stop offset="0%" stopColor="#fff6d6" />
          <stop offset="100%" stopColor="#f6cf68" />
        </radialGradient>
      </defs>
      <circle r="100" fill="url(#scenery-sun-glow)" className="sun-glow" />
      <g className="sun-rays" fill="#f3c55a" opacity="0.4">
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M-6 -46 L0 -86 L6 -46Z" transform={`rotate(${i * 30})`} />
        ))}
      </g>
      <circle r="36" fill="url(#scenery-sun-core)" />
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
