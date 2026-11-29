// The Kaplay side of Fact Catcher: a basket at the bottom and two answers falling each round, FACT
// and MYTH. The statement itself is shown by React above the canvas (readable, and screen readers
// get it); this file only runs the moving parts and reports what happened. Kaplay is imported
// dynamically, so its code only loads on the game page.

import type { Card } from "@/lib/client/myth-or-fact";
import { catchPoints, fallSpeed, LIVES } from "@/lib/client/fact-catcher";

const W = 640;
const H = 440;
const BASKET_W = 120;
const BASKET_Y = H - 34;
const ORB_R = 46;
const KEY_SPEED = 520; // px per second

/** What happened at the end of a round. */
export interface RoundResult {
  outcome: "right" | "wrong" | "missed";
  points: number;
  score: number;
  lives: number;
  streak: number;
}

/** How the game talks to the page around it. */
export interface CatcherHooks {
  nextCard(): Card;
  onRound(card: Card, round: number): void;
  onResult(result: RoundResult, card: Card): void;
  onGameOver(): void;
}

/** Starts a game on `canvas` and returns a function that stops it and frees the canvas. */
export async function startFactCatcher(
  canvas: HTMLCanvasElement,
  opts: { relaxed: boolean; reducedMotion: boolean },
  hooks: CatcherHooks,
): Promise<() => void> {
  const { default: kaplay } = await import("kaplay");
  const k = kaplay({
    canvas,
    width: W,
    height: H,
    global: false,
    background: [250, 247, 240],
    touchToMouse: true,
    letterbox: true,
    stretch: true,
    debug: false,
    // Sharp on phones and retina screens, in a smooth font rather than the default pixel one.
    pixelDensity: Math.min(2, window.devicePixelRatio || 1),
    font: "sans-serif",
  });

  const green = k.rgb(61, 107, 75);
  const red = k.rgb(168, 73, 47);
  const ink = k.rgb(30, 63, 43);

  // Ground and basket.
  k.add([k.rect(W, 8), k.pos(0, H - 8), k.color(205, 182, 143)]);
  const basket = k.add([
    k.rect(BASKET_W, 22, { radius: 10 }),
    k.pos(W / 2, BASKET_Y),
    k.anchor("center"),
    k.area(),
    k.color(ink),
    k.z(2),
    "basket",
  ]);
  // A rim, so it reads as a basket rather than a bar.
  basket.add([k.rect(BASKET_W + 16, 8, { radius: 4 }), k.pos(0, -12), k.anchor("center"), k.color(ink)]);

  let score = 0;
  let lives = LIVES;
  let streak = 0;
  let round = 0;
  let card: Card | null = null;
  let resolved = true;
  let over = false;
  let target: number | null = null; // where a mouse or finger wants the basket

  k.onMouseMove((p) => {
    target = p.x;
  });
  k.onUpdate(() => {
    if (over) return;
    let dx = 0;
    if (k.isKeyDown(["left", "a"])) dx -= 1;
    if (k.isKeyDown(["right", "d"])) dx += 1;
    if (dx) {
      target = null;
      basket.pos.x += dx * KEY_SPEED * k.dt();
    } else if (target !== null) {
      // Ease towards the pointer, so a tap on the far side still feels like movement.
      basket.pos.x += (target - basket.pos.x) * Math.min(1, k.dt() * 14);
    }
    const half = BASKET_W / 2 + 8; // the rim sticks out 8px each side
    basket.pos.x = Math.max(half, Math.min(W - half, basket.pos.x));
  });

  function floatText(text: string, x: number, y: number, colour: ReturnType<typeof k.rgb>) {
    k.add([
      k.text(text, { size: 30 }),
      k.pos(x, y),
      k.anchor("center"),
      k.color(colour),
      k.opacity(1),
      k.move(k.vec2(0, -1), 60),
      k.lifespan(0.9, { fade: 0.5 }),
      k.z(3),
    ]);
  }

  function endRound(outcome: RoundResult["outcome"], at: { x: number; y: number }) {
    if (resolved || !card) return;
    resolved = true;
    const right = outcome === "right";
    streak = right ? streak + 1 : 0;
    const points = right ? catchPoints(streak) : 0;
    score += points;
    if (!right) lives -= 1;
    k.get("orb").forEach((o) => k.destroy(o));
    if (right) floatText(`+${points}`, at.x, at.y - 20, green);
    else {
      floatText(outcome === "missed" ? "too slow" : `it's a ${card.isFact ? "fact" : "myth"}`, at.x, at.y - 20, red);
      if (!opts.reducedMotion) k.shake(6);
    }
    hooks.onResult({ outcome, points, score, lives, streak }, card);
    if (lives <= 0) {
      over = true;
      k.wait(0.9, () => hooks.onGameOver());
    } else {
      k.wait(0.8, startRound);
    }
  }

  function startRound() {
    card = hooks.nextCard();
    round += 1;
    resolved = false;
    hooks.onRound(card, round);
    const speed = fallSpeed(round - 1, opts.relaxed);
    // One answer in each half, so they never overlap; which side is which is random.
    const left = k.rand(ORB_R + 20, W / 2 - ORB_R - 30);
    const right = k.rand(W / 2 + ORB_R + 30, W - ORB_R - 20);
    const factOnLeft = Math.random() < 0.5;
    for (const [x, saysFact] of [
      [left, factOnLeft],
      [right, !factOnLeft],
    ] as const) {
      const orb = k.add([
        k.circle(ORB_R),
        k.pos(x, -ORB_R),
        k.anchor("center"),
        k.area(),
        k.color(saysFact ? green : red),
        k.outline(4, k.rgb(255, 255, 255)),
        k.move(k.vec2(0, 1), speed),
        k.z(1),
        "orb",
        { saysFact },
      ]);
      orb.add([k.text(saysFact ? "FACT" : "MYTH", { size: 24 }), k.anchor("center"), k.color(255, 255, 255)]);
    }
  }

  k.onCollide("basket", "orb", (_b, orb) => {
    const saysFact = (orb as unknown as { saysFact: boolean }).saysFact;
    endRound(saysFact === card?.isFact ? "right" : "wrong", orb.pos);
  });
  k.onUpdate("orb", (orb) => {
    if (orb.pos.y > H + ORB_R) endRound("missed", { x: orb.pos.x, y: H - 40 });
  });

  // A beat before the first statement, so the player can find the basket.
  k.wait(0.6, startRound);

  return () => k.quit();
}
