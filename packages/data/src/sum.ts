/**
 * A sum that does not depend on the order of its parts: smallest first, with the rounding error carried along.
 * The same rows shuffled give the same total, to the last digit.
 */
export function add(values: readonly number[]): number {
  let sum = 0;
  let lost = 0;
  for (const v of Float64Array.from(values).sort()) {
    const t = sum + v;
    lost += Math.abs(sum) >= Math.abs(v) ? sum - t + v : v - t + sum;
    sum = t;
  }
  return sum + lost;
}

export const round = (n: number, decimals: number): number => (Number.isInteger(n) || Math.abs(n) > 1e15 ? n : Number(n.toFixed(decimals)));
