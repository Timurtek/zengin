import type { BoardSpec } from "@zenginui/data";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Board } from "../src/index.js";

afterEach(() => { cleanup(); window.history.replaceState(null, "", "/"); });

const rows = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10)).flatMap((date, i) => [
  { date, product: "Beans", channel: "Web", revenue: i < 30 ? 10 : 20, orders: 1 },
  { date, product: "Mugs", channel: "Shop", revenue: 5, orders: 1 },
]);
const spec: BoardSpec = {
  fields: { revenue: { kind: "money", currency: "USD" } }, range: "last-30-days", compare: "previous-period",
  views: [{ chart: "stat", measure: "revenue" }, { chart: "stat", measure: "orders" }, { chart: "area", measure: "revenue", by: "date" }, { chart: "bar", measure: "revenue", by: "product" }, { chart: "table", measure: "revenue", by: "channel" }],
};
const tile = (name: RegExp) => within(screen.getByRole("group", { name: /Key numbers/ })).getByRole("button", { name });
const draw = (props: Partial<Parameters<typeof Board>[0]> = {}) => <Board title="Sales" data={rows} spec={spec} {...props} />;

describe("Board", () => {
  it("filters everything but the list a name was picked from", () => {
    render(draw());
    expect(tile(/Revenue/).textContent).toContain("$750");
    fireEvent.click(screen.getByRole("button", { name: /^Beans/ }));
    expect(tile(/Revenue/).textContent).toContain("$600");
    expect(screen.getByRole("button", { name: /^Mugs/ })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: /Beans revenue is up 100.0%/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Beans/, pressed: true }));
    expect(tile(/Revenue/).textContent).toContain("$750");
  });
  it("shows the number of the tile that was pressed", () => {
    render(draw());
    fireEvent.click(tile(/Orders/));
    expect(screen.getByRole("heading", { level: 2, name: "Orders are holding steady" })).toBeTruthy();
  });
  it("keeps the choices in the address, and the page's own parameters with them", () => {
    window.history.replaceState(null, "", "/?tab=sales#top");
    const { unmount } = render(draw({ saveInUrl: true }));
    fireEvent.click(screen.getByRole("button", { name: /^Beans/ }));
    fireEvent.click(screen.getByRole("button", { name: "7 days" }));
    expect(window.location.search).toBe("?tab=sales&range=last-7-days&where.product=Beans");
    expect(window.location.hash).toBe("#top");
    unmount();
    render(draw({ saveInUrl: true }));
    expect(tile(/Revenue/).textContent).toContain("$140");
  });
  it("leaves the address alone unless asked", () => {
    render(draw());
    fireEvent.click(screen.getByRole("button", { name: "7 days" }));
    expect(window.location.search).toBe("");
  });
  it("keeps the last good numbers, and the filters, through a refresh that fails", () => {
    const retry = vi.fn();
    const { rerender, container } = render(draw());
    fireEvent.click(screen.getByRole("button", { name: /^Beans/ }));
    rerender(draw({ status: "loading" }));
    expect(container.querySelector(".z-skeleton")).toBeNull();
    expect(tile(/Revenue/).textContent).toContain("$600");
    rerender(draw({ status: "error", updatedAt: Date.now() - 12 * 60_000, onRetry: retry }));
    expect(screen.getByRole("alert").textContent).toContain("12 minutes ago");
    expect(tile(/Revenue/).textContent).toContain("$600");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
    rerender(draw({ data: rows.map((r) => ({ ...r, revenue: r.revenue * 2 })) }));
    expect(tile(/Revenue/).textContent).toContain("$1,200");
  });
  it("says what is wrong when there is nothing to show", () => {
    const { rerender, container, unmount } = render(draw({ data: undefined, status: "loading" }));
    expect(container.querySelector(".z-skeleton")).toBeTruthy();
    rerender(draw({ data: undefined, status: "error" }));
    expect(screen.getByText("The data could not be loaded")).toBeTruthy();
    rerender(draw({ data: [] }));
    expect(screen.getByText("No rows yet")).toBeTruthy();
    unmount();
    render(draw({ spec: { ...spec, range: { from: "2020-01-01", to: "2020-01-31" } } }));
    expect(screen.getAllByText("No rows here")).toHaveLength(3);
  });
  it("moves one cursor through every chart of time", () => {
    const { container } = render(draw({ spec: { ...spec, views: [{ chart: "area", measure: "revenue", by: "date" }, { chart: "area", measure: "orders", by: "date", title: "Orders" }] } }));
    fireEvent.keyDown(screen.getAllByRole("slider")[0]!, { key: "Home" });
    expect(container.querySelectorAll(".z-chart__cursor[data-on]")).toHaveLength(2);
    expect(container.querySelectorAll(".z-chart__readout[data-on]")).toHaveLength(1);
  });
  it("gives a name one color, whatever is filtered", () => {
    const mixed = [["Web", "Beans", 9], ["Web", "Mugs", 1], ["Shop", "Beans", 2], ["Shop", "Mugs", 6], ["Fair", "Beans", 1]].flatMap(([channel, product, n]) => Array.from({ length: 2 + Number(n) }, () => ({ channel, product, orders: n })));
    const views: BoardSpec["views"] = [{ chart: "donut", measure: "orders", by: "channel" }, { chart: "bar", measure: "orders", by: "product" }];
    const { container } = render(<Board title="Sales" data={mixed} spec={{ views }} />);
    const colors = () => Object.fromEntries([...container.querySelectorAll(".z-donut__row")].map((r) => [r.querySelector(".z-donut__name")!.textContent, r.querySelector(".z-donut__key")!.getAttribute("data-tone")]));
    const before = colors();
    fireEvent.click(screen.getByRole("button", { name: /^Mugs/ }));
    const after = colors();
    expect(Object.keys(after)).toEqual(["Shop", "Web"]);
    for (const [name, tone] of Object.entries(after)) expect(tone).toBe(before[name]);
  });
  it("prints on white", () => {
    const { container } = render(draw());
    fireEvent(window, new Event("beforeprint"));
    expect(container.querySelector(".z-board")!.getAttribute("data-theme")).toBe("light");
    fireEvent(window, new Event("afterprint"));
    expect(container.querySelector(".z-board")!.hasAttribute("data-theme")).toBe(false);
  });
});
