import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BarChart, BarList, DonutChart, LineChart, ScatterChart } from "../src/index.js";
import { followed, pile } from "../src/internal/chart.js";

describe("stacked areas", () => {
  const series = [{ name: "A", values: [1, null, 3, null] }, { name: "B", values: [10, 20, null, null] }];
  it("adds each series to the one below, with a gap only where all are missing", () => {
    expect(pile(series, 4).map((s) => s.values)).toEqual([[1, 0, 3, null], [11, 20, 3, null]]);
  });
  it("reads each series' own value and the total", () => {
    const { container } = render(<LineChart aria-label="x" stacked labels={["a", "b", "c", "d"]} series={series} />);
    fireEvent.keyDown(screen.getByRole("slider"), { key: "Home" });
    expect(container.querySelector(".z-chart__readout")).toHaveTextContent("aB10A1Total11");
    expect(container.querySelectorAll(".z-chart__area[data-stacked]").length).toBeGreaterThan(0);
  });
});

describe("DonutChart", () => {
  const parts = [{ name: "Web", value: 75 }, { name: "Shop", value: 25 }, { name: "Refunds", value: -5 }];
  it("shows the whole, then the part under the cursor, and leaves out what is not a part", () => {
    const { container } = render(<DonutChart aria-label="Sales" label="Sales" parts={parts} format="number" />);
    const middle = container.querySelector(".z-donut__middle")!;
    expect(middle).toHaveTextContent("100Sales");
    const slider = screen.getByRole("slider");
    fireEvent.keyDown(slider, { key: "End" });
    expect(middle).toHaveTextContent("25Shop, 25.0%");
    expect(slider).toHaveAttribute("aria-valuetext", "Shop: Value 25");
    expect(container.querySelectorAll(".z-donut__part")).toHaveLength(2);
  });
  it("says so when there is nothing to divide", () => {
    const { container } = render(<DonutChart aria-label="Sales" parts={[{ name: "Web", value: 0 }]} />);
    expect(container.querySelector(".z-donut__middle")).toHaveTextContent("No data");
    expect(container.innerHTML).not.toContain("NaN");
  });
});

describe("ScatterChart", () => {
  it("walks left to right whatever order the rows came in, and names both measures", () => {
    render(<ScatterChart aria-label="Orders against spend" xLabel="Spend" yLabel="Orders" xFormat={{ currency: "USD" }} points={[{ x: 30, y: 3, name: "C" }, { x: 10, y: 1, name: "A" }, { x: NaN, y: 2 }]} />);
    const slider = screen.getByRole("slider");
    fireEvent.keyDown(slider, { key: "Home" });
    expect(slider).toHaveAttribute("aria-valuetext", "A: Spend $10, Orders 1");
    expect(slider).toHaveAttribute("aria-valuemax", "2");
  });
  it("draws an empty chart without breaking", () => expect(render(<ScatterChart aria-label="x" xLabel="a" yLabel="b" points={[]} />).container.innerHTML).not.toContain("NaN"));
});

describe("BarList", () => {
  const items = [{ name: "Gift Box", value: 30, now: 20, before: 10 }, { name: "Decaf", value: -5 }, { name: "Mug", value: null }];
  it("measures the change on comparable days, and says the full value", () => {
    const { container } = render(<BarList aria-label="Products" items={items} format="number" />);
    const [gift, decaf, mug] = [...container.querySelectorAll("li")];
    expect(gift).toHaveTextContent("Gift Box30up 100.0%");
    expect(decaf!.querySelector<HTMLElement>(".z-barlist__fill")!.style.left).toBe("0%");
    expect(mug).toHaveTextContent("No data");
  });
  it("filters by a row, and lets go of it", () => {
    const pick = vi.fn();
    const { rerender } = render(<BarList aria-label="Products" items={items} onSelect={pick} />);
    fireEvent.click(screen.getByRole("button", { name: /Gift Box/ }));
    rerender(<BarList aria-label="Products" items={items} onSelect={pick} selected="Gift Box" />);
    expect(screen.getByRole("button", { name: /Gift Box/ })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: /Gift Box/ }));
    expect(pick.mock.calls).toEqual([["Gift Box"], [null]]);
  });
});

it("draws a line over bars on the bars' own axis", () => {
  const { container } = render(<BarChart aria-label="x" labels={["a", "b"]} series={[{ name: "Revenue", values: [10, 20] }, { name: "Target", values: [90, 95], line: true }]} />);
  expect(container.querySelectorAll(".z-chart__bar")).toHaveLength(2);
  expect(container.querySelectorAll(".z-chart__over .z-chart__line")).toHaveLength(1);
  expect(container.querySelector("svg")).toHaveTextContent("100");
});

describe("a shared cursor", () => {
  const days = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"];
  const on = (c: HTMLElement) => [c.querySelector(".z-chart__cursor")?.hasAttribute("data-on") ?? false, c.querySelector(".z-chart__readout")?.hasAttribute("data-on") ?? false];
  it("tells the others the day, and shows theirs without opening a panel", () => {
    const moved = vi.fn();
    const draw = (cursor: string | null) => <LineChart aria-label="x" dates={days} series={[{ name: "A", values: [1, 2, 3, 4] }]} cursor={cursor} onCursorChange={moved} />;
    const { container, rerender } = render(draw(null));
    fireEvent.keyDown(screen.getByRole("slider"), { key: "Home" });
    expect(moved).toHaveBeenLastCalledWith("2026-12-01");
    fireEvent.keyDown(screen.getByRole("slider"), { key: "Escape" });
    expect(moved).toHaveBeenLastCalledWith(null);
    rerender(draw("2026-12-03"));
    expect(on(container)).toEqual([true, false]);
    rerender(draw("2027-02-01"));
    expect(on(container)).toEqual([false, false]);
  });
  it("finds the week a day is in, and no week for a day outside them", () => {
    const weeks = ["2026-11-30", "2026-12-07", "2026-12-14"];
    expect(["2026-12-09", "2026-12-20", "2026-12-21", "2026-11-29"].map((d) => followed(d, weeks, true))).toEqual([1, 2, null, null]);
  });
});

it("filters by a part of a donut, but not by what was folded together", () => {
  const pick = vi.fn();
  render(<DonutChart aria-label="Sales" parts={[{ name: "Web", value: 75 }, { name: "Other (3)", value: 25, selectable: false }]} onSelect={pick} selected="Web" />);
  expect(screen.queryByRole("button", { name: /Other/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Web/, pressed: true }));
  expect(pick).toHaveBeenCalledWith(null);
});
