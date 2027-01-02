import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { BarChart, LineChart } from "../src";

/** A direction study: the charts as a product would frame them. The card, donut and bar list are sketches here, not components yet. */
const css = `
.an { display: grid; grid-template-columns: repeat(6, 1fr); gap: var(--spacing-4); padding: var(--spacing-6); max-width: 1120px; box-sizing: border-box; font-family: var(--font-sans); color: var(--color-text); }
.an-card { display: flex; flex-direction: column; gap: var(--spacing-4); padding: var(--spacing-6); background: var(--color-surface); border: var(--border-width) solid var(--color-border); border-radius: var(--radius-xl); min-width: 0; }
.an-head { display: grid; gap: var(--spacing-1); }
.an-title { margin: 0; font-size: var(--text-sm); font-weight: var(--font-weight-medium); color: var(--color-text-muted); }
.an-value { display: flex; align-items: baseline; gap: var(--spacing-2); font-size: var(--text-3xl); font-weight: var(--font-weight-semibold); letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
.an-delta { font-size: var(--text-sm); font-weight: var(--font-weight-medium); letter-spacing: 0; color: var(--color-success); }
.an-delta[data-down] { color: var(--color-danger); }
.an-note { font-size: var(--text-sm); font-weight: 400; letter-spacing: 0; color: var(--color-text-muted); }
.an-donut { display: flex; align-items: center; gap: var(--spacing-6); flex: 1; }
.an-list { display: grid; gap: var(--spacing-3); flex: 1; margin: 0; padding: 0; list-style: none; font-size: var(--text-sm); }
.an-list li { display: flex; align-items: center; gap: var(--spacing-2); color: var(--color-text-muted); }
.an-list b { margin-left: auto; font-weight: var(--font-weight-medium); color: var(--color-text); font-variant-numeric: tabular-nums; }
.an-dot { width: 8px; height: 8px; border-radius: 99px; flex: none; }
.an-bar { position: relative; display: flex; align-items: center; height: 34px; padding: 0 var(--spacing-3); font-size: var(--text-sm); }
.an-bar i { position: absolute; inset: 0 auto 0 0; border-radius: var(--radius-md); background: var(--color-primary); opacity: 0.12; }
.an-bar span { position: relative; }
.an-bar b { position: relative; margin-left: auto; font-weight: var(--font-weight-medium); font-variant-numeric: tabular-nums; }
`;

function Card({ span, title, value, delta, down, note, children }: { span: number; title: string; value?: string; delta?: string; down?: boolean; note?: string; children: ReactNode }) {
  return (
    <section className="an-card" style={{ gridColumn: `span ${span}` }}>
      <div className="an-head">
        <h3 className="an-title">{title}</h3>
        {value && (
          <div className="an-value">
            {value}
            {delta && <span className="an-delta" data-down={down || undefined}>{delta}</span>}
            {note && <span className="an-note">{note}</span>}
          </div>
        )}
      </div>
      {children}
    </section>
  );
}

const SHARE: [string, number, string][] = [["Direct", 42, "--color-primary"], ["Search", 27, "--color-series-2"], ["Social", 18, "--color-series-3"], ["Referral", 13, "--color-series-4"]];

function Donut() {
  const r = 58;
  const c = 2 * Math.PI * r;
  const starts = SHARE.map((_, i) => SHARE.slice(0, i).reduce((n, [, v]) => n + v, 0));
  return (
    <div className="an-donut">
      <svg width="148" height="148" viewBox="0 0 148 148" aria-hidden="true">
        {SHARE.map(([name, v, color], i) => (
          <circle key={name} cx="74" cy="74" r={r} fill="none" stroke={`var(${color})`} strokeWidth="18" strokeDasharray={`${(v / 100) * c - 3} ${c}`} strokeDashoffset={-(starts[i]! / 100) * c} transform="rotate(-90 74 74)" />
        ))}
        <text x="74" y="76" textAnchor="middle" style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.03em", fill: "var(--color-text)" }}>24.8k</text>
        <text x="74" y="94" textAnchor="middle" style={{ fontSize: 12, fill: "var(--color-text-muted)" }}>visits</text>
      </svg>
      <ul className="an-list">
        {SHARE.map(([name, v, color]) => (
          <li key={name}>
            <span className="an-dot" style={{ background: `var(${color})` }} />
            {name}
            <b>{v}%</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

const DAYS = Array.from({ length: 30 }, (_, i) => `Aug ${i + 1}`);
const now = DAYS.map((_, i) => Math.round(13200 + i * 360 + Math.sin(i / 2.1) * 1900 + Math.cos(i / 4.7) * 1300));
const before = DAYS.map((_, i) => Math.round(11800 + i * 190 + Math.sin(i / 2.8 + 1) * 1500));
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug"];
const REGIONS = ["Americas", "Europe", "Asia", "Africa", "Oceania"];
const PAGES: [string, number][] = [["/pricing", 8420], ["/docs/install", 6310], ["/", 5980], ["/blog/charts", 3140], ["/changelog", 1870]];
const usd = (n: number) => (n >= 1000 ? `$${(n / 1000).toFixed(n % 1000 ? 1 : 0)}k` : `$${n}`);

function Page() {
  return (
    <div className="an">
      <style>{css}</style>
      <Card span={6} title="Revenue, August" value="$24.1k" delta="+12.4%" note="against last month">
        <LineChart aria-label="Revenue, last 30 days" labels={DAYS} area height={260} formatValue={usd} series={[{ name: "This month", values: now }, { name: "Last month", values: before, tone: "neutral" }]} />
      </Card>
      <Card span={3} title="Signups by plan" value="192" delta="+8.1%">
        <BarChart aria-label="Signups by plan" labels={MONTHS} height={200} series={[{ name: "Free", values: [64, 82, 71, 93, 88, 104, 97, 118] }, { name: "Pro", values: [32, 41, 46, 52, 49, 61, 66, 74] }]} />
      </Card>
      <Card span={3} title="Sales by region" value="$412k" delta="-2.3%" down>
        <BarChart stacked aria-label="Sales by region" labels={MONTHS} height={200} series={REGIONS.map((name, k) => ({ name, values: MONTHS.map((_, i) => Math.round((20 - k * 3) * (1 + i * 0.07) + ((i * (k + 3)) % 5))) }))} />
      </Card>
      <Card span={3} title="Traffic by channel">
        <Donut />
      </Card>
      <Card span={3} title="Top pages">
        <div style={{ display: "grid", gap: "var(--spacing-1)" }}>
          {PAGES.map(([path, views]) => (
            <div key={path} className="an-bar">
              <i style={{ width: `${(views / 8420) * 100}%` }} />
              <span>{path}</span>
              <b>{views.toLocaleString("en-US")}</b>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

const meta = { title: "Studies/Analytics", component: Page, parameters: { layout: "fullscreen" } } satisfies Meta<typeof Page>;
export default meta;

export const Overview: StoryObj<typeof meta> = {};
