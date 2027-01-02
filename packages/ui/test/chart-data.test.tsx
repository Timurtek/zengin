import { readFileSync } from "node:fs";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { BarChart, LineChart, Sparkline } from "../src/index.js";
import { extent, formats, readoutLeft, READOUT_WIDTH, spread, timeTicks, dayTime } from "../src/internal/chart.js";
import { buildBoard, change, parseSales, read } from "../stories/board/data.js";

afterEach(cleanup);

const cursorX = (c: HTMLElement): number => Number(/translate\(([\d.]+)px/.exec(c.querySelector<SVGElement>(".z-chart__cursor > rect")!.style.transform)![1]);

describe("charts drawn from data", () => {
  it("is in the HTML before any script runs", () => {
    const html = renderToString(
      <>
        <LineChart aria-label="Revenue" series={[{ name: "Revenue", values: [1, 2, 3] }]} />
        <BarChart aria-label="Plans" series={[{ name: "Plans", values: [1, 2] }]} />
        <Sparkline aria-label="Trend" values={[1, 2, 3]} />
      </>,
    );
    expect(html.match(/z-chart__line/g)).toHaveLength(2);
    expect(html.match(/z-chart__bar/g)).toHaveLength(2);
  });

  it("places points at their true distance in time", () => {
    const { container } = render(<LineChart aria-label="Revenue" dates={["2026-12-01", "2026-12-02", "2026-12-11"]} series={[{ name: "Revenue", values: [1, 2, 3] }]} />);
    const plot = screen.getByRole("slider");
    const at = ["Home", "ArrowRight", "ArrowRight"].map((key) => {
      fireEvent.keyDown(plot, { key });
      return cursorX(container);
    });
    expect((at[1]! - at[0]!) / (at[2]! - at[0]!)).toBeCloseTo(0.1, 2);
    expect(plot).toHaveAttribute("aria-valuetext", "Fri, Dec 11: Revenue 3");
  });

  it("bridges dates that are absent from the data, and hatches ones known to be missing", () => {
    const { container, rerender } = render(<LineChart aria-label="R" dates={["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-09", "2026-12-10"]} series={[{ name: "R", values: [1, 2, 3, 4, 5] }]} />);
    expect(container.querySelectorAll('[data-kind="bridge"]')).toHaveLength(1);
    rerender(<LineChart aria-label="R" dates={["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]} series={[{ name: "R", values: [1, null, null, 4] }, { name: "Before", values: [1, 1, 1, 1], compare: true }]} />);
    expect(container.querySelector("rect[fill*='hatch']")).toBeInTheDocument();
    expect(screen.getByText("No data", { selector: "text" })).toBeInTheDocument();
  });

  it("draws an unfinished period dashed, says so, and does not compare it", () => {
    const { container } = render(<LineChart partial aria-label="R" labels={["Mon", "Tue", "Wed"]} series={[{ name: "Now", values: [10, 12, 4] }, { name: "Before", values: [8, 8, 8], compare: true }]} />);
    expect(container.querySelectorAll('path[data-kind="partial"].z-chart__line')).toHaveLength(1);
    const plot = screen.getByRole("slider");
    fireEvent.keyDown(plot, { key: "Home" });
    expect(container.querySelector(".z-chart__readout")).toHaveTextContent("Change+25.0%");
    fireEvent.keyDown(plot, { key: "End" });
    expect(container.querySelector(".z-chart__readout")).toHaveTextContent("so far");
    expect(container.querySelector(".z-chart__readout")).not.toHaveTextContent("Change");
  });

  it("leaves out a note it has no room for, and never marks the peak twice", () => {
    const { container } = render(<LineChart peak aria-label="R" labels={["a", "b", "c", "d"]} notes={[{ at: "d", label: "Launch day" }, { at: "zzz", label: "Nowhere" }]} series={[{ name: "R", values: [1, 2, 3, 9] }]} />);
    const words = [...container.querySelectorAll(".z-chart__note")].map((n) => n.textContent);
    expect(words).toEqual(["Launch day", "9"]);
  });

  it("starts a fill at zero and lets a bare line use its height", () => {
    const series = [{ name: "R", values: [48_000, 50_000] }];
    expect(extent(series).min).toBe(0);
    expect(extent(series, false, true).min).toBe(48_000);
  });

  it("writes values from a plain description", () => {
    const usd = formats({ currency: "USD" });
    expect([usd.full(31.79), usd.full(126_519.4), usd.axis(20_000), usd.axis(0)]).toEqual(["$31.79", "$126,519", "$20K", "$0"]);
    expect(formats("percent").full(0.294)).toBe("29.4%");
    expect(formats("number", (n) => `${n} u`).axis(3)).toBe("3 u");
  });

  it("makes room for long value labels", () => {
    const { container } = render(<BarChart aria-label="R" formatValue={(n) => `$${n.toLocaleString("en-US")}.00`} series={[{ name: "R", values: [1_250_000] }]} />);
    const tick = [...container.querySelectorAll(".z-chart__tick")].find((t) => t.textContent === "$1,500,000.00")!;
    expect(Number(tick.getAttribute("x"))).toBeGreaterThan(80);
  });

  it("ticks on Mondays and month starts, and never more than fit", () => {
    const ticks = (from: string, to: string, n: number) => timeTicks(dayTime(from), dayTime(to), n).map((t) => t.label);
    expect(ticks("2026-12-01", "2026-12-30", 6)).toEqual(["Dec 7", "Dec 14", "Dec 21", "Dec 28"]);
    expect(ticks("2026-07-04", "2027-02-20", 8)).toEqual(["Aug", "Sep", "Oct", "Nov", "Dec", "2027", "Feb"]);
  });

  it("keeps end labels apart and the readout on the chart", () => {
    expect(spread([100, 102, 10], 16, 0, 200)).toEqual([100, 116, 10]);
    expect(spread([198, 199], 16, 0, 200)).toEqual([184, 200]);
    for (const x of [0, 150, 300]) {
      expect(readoutLeft(x, 300)).toBeGreaterThanOrEqual(0);
      expect(readoutLeft(x, 300) + READOUT_WIDTH).toBeLessThanOrEqual(300);
    }
  });
});

describe("the revenue board's sums", () => {
  const rows = parseSales(readFileSync("stories/board/sales.csv", "utf8"));
  const pct = (n: number | null): string => (n! * 100).toFixed(1);

  // The expected figures come from a separate SQL query over the same file, not from this code.
  it.each([
    [30, 126_519, 3_980, 27, "29.4", "17.4", "69.6"],
    [90, 331_014, 11_050, 87, "26.3", "25.4", "64.0"],
  ])("matches SQL over %i days", (days, revenue, orders, compared, up, ordersUp, subs) => {
    const b = buildBoard(rows, { days, today: "2026-12-30", product: null });
    expect([Math.round(b.now.revenue), b.now.orders, b.comparedDays]).toEqual([revenue, orders, compared]);
    expect(pct(change(b.matched.revenue, b.before.revenue))).toBe(up);
    expect(pct(change(b.matched.orders, b.before.orders))).toBe(ordersUp);
    const line = b.channels.find((c) => c.name === "Subscriptions")!;
    expect(pct(change(line.matched.revenue, line.before.revenue))).toBe(subs);
    for (const part of [b.products, b.channels]) expect(part.reduce((n, l) => n + l.now.revenue, 0)).toBeCloseTo(b.now.revenue, 4);
    expect(b.missing).toEqual(["2026-12-12", "2026-12-13"]);
  });

  it("gives the same board whatever order the rows come in, and never averages averages", () => {
    const o = { days: 30, today: "2026-12-30", product: "Gift Box" };
    const [a, z] = [buildBoard(rows, o), buildBoard([...rows].reverse(), o)];
    expect(z.now.revenue).toBeCloseTo(a.now.revenue, 6);
    expect(z.channels.map((c) => c.name)).toEqual(a.channels.map((c) => c.name));
    expect(read(a.now, "average")).toBeCloseTo(a.now.revenue / a.now.orders, 10);
  });
});
