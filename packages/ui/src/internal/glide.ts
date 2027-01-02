import { useEffect, useLayoutEffect, useRef } from "react";

/** A spring: how hard it pulls, and how much it resists. */
interface Spring {
  pull: number;
  drag: number;
}
/** The cursor keeps up with the hand; the panel trails a little behind it, which is what reads as weight. */
const CURSOR: Spring = { pull: 320, drag: 33 };
const PANEL: Spring = { pull: 150, drag: 24 };
/** Back on the chart this soon after leaving it, the cursor glides over instead of starting afresh. */
const LINGER = 180;

export interface Glide {
  cursor: number;
  panel: number;
}

interface Body {
  at: number;
  speed: number;
}

/** Moves a spring on by `ms`, in steps small enough that a slow frame gives the same path as a fast one. */
export function advance(b: Body, to: number, s: Spring, ms: number): boolean {
  for (let left = Math.min(ms, 64); left > 0; left -= 4) {
    const dt = Math.min(4, left) / 1000;
    b.speed += (s.pull * (to - b.at) - s.drag * b.speed) * dt;
    b.at += b.speed * dt;
  }
  if (Math.abs(to - b.at) > 0.05 || Math.abs(b.speed) > 2) return false;
  b.at = to;
  b.speed = 0;
  return true;
}

const still = (): boolean => typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Glides to wherever `to` points and calls `paint` on each frame with where things are now. React renders once per
 * point, and the frames between never touch it. `paint` writes transforms to elements that leave them out of their
 * props. With reduced motion, everything is in its place at once.
 */
export function useGlide(to: Glide | null, paint: (now: Glide) => void): void {
  const draw = useRef(paint);
  const goal = useRef<Glide | null>(null);
  const state = useRef<{ cursor: Body; panel: Body; frame: number; left: number; seen: boolean }>({ cursor: { at: 0, speed: 0 }, panel: { at: 0, speed: 0 }, frame: 0, left: 0, seen: false });

  useBeforePaint(() => {
    draw.current = paint;
    const s = state.current;
    const was = goal.current;
    goal.current = to;
    if (!to) {
      if (was) s.left = performance.now();
      return;
    }
    const fresh = !s.seen || (!was && performance.now() - s.left > LINGER);
    s.seen = true;
    if (fresh || still()) {
      s.cursor = { at: to.cursor, speed: 0 };
      s.panel = { at: to.panel, speed: 0 };
    }
    draw.current({ cursor: s.cursor.at, panel: s.panel.at });
    if (s.frame || (s.cursor.at === to.cursor && s.panel.at === to.panel)) return;
    let last = performance.now();
    const step = (now: number): void => {
      const g = goal.current;
      s.frame = 0;
      if (!g) return;
      const ms = Math.max(0, now - last);
      last = now;
      const there = [advance(s.cursor, g.cursor, CURSOR, ms), advance(s.panel, g.panel, PANEL, ms)];
      draw.current({ cursor: s.cursor.at, panel: s.panel.at });
      if (!there.every(Boolean)) s.frame = requestAnimationFrame(step);
    };
    s.frame = requestAnimationFrame(step);
  });
  useEffect(() => () => cancelAnimationFrame(state.current.frame), []);
}

/** Puts an element somewhere without telling React. */
export function place(el: HTMLElement | SVGElement | null | undefined, x: number, y = 0): void {
  if (el) el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
}
