import { describe, expect, it } from "vitest";
import { indexBefore, lineAt } from "../src/internal/chart.js";
import { advance } from "../src/internal/glide.js";

const spring = { pull: 320, drag: 33 };
const run = (frame: number, until: number): number[] => {
  const b = { at: 0, speed: 0 };
  const out: number[] = [];
  for (let t = 0; t < until; t += frame) {
    advance(b, 100, spring, frame);
    out.push(b.at);
  }
  return out;
};

describe("gliding", () => {
  it("arrives, without swinging past by more than a hair", () => {
    const path = run(16, 800);
    expect(path[path.length - 1]).toBe(100);
    expect(Math.max(...path)).toBeLessThan(101);
  });
  it("follows the same path on a slow screen as on a fast one", () => {
    expect(run(8, 160)[19]).toBeCloseTo(run(32, 160)[4]!, 6);
  });
  it("keeps its speed when the target moves", () => {
    const b = { at: 0, speed: 0 };
    advance(b, 100, spring, 48);
    const speed = b.speed;
    advance(b, 200, spring, 4);
    expect(b.speed).toBeGreaterThan(speed);
  });
});

describe("a dot on the line", () => {
  const points: [number, number][] = [[0, 10], [10, 40], [20, 20], [30, 25]];
  it("passes through every point and stays between its neighbors", () => {
    const at = lineAt([points], true);
    for (const [x, y] of points) expect(at(x)).toBeCloseTo(y, 9);
    for (let x = 0; x <= 10; x += 0.5) expect(at(x)).toBeGreaterThanOrEqual(10), expect(at(x)).toBeLessThanOrEqual(40);
  });
  it("crosses a gap in a straight line, and stays put past the ends", () => {
    const at = lineAt([[[0, 0], [10, 10]], [[20, 30]]], true);
    expect([at(15), at(-5), at(99)]).toEqual([20, 0, 30]);
  });
  it("finds the point before a place", () => expect([-1, 0, 5, 10, 99].map((x) => indexBefore([0, 10, 20], x))).toEqual([0, 0, 0, 1, 2]));
});
