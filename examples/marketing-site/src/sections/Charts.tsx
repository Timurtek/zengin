import { Button, Icon } from "@zenginui/ui";
import { lazy, Suspense } from "react";

/** The map's outlines are most of the weight here, so the charts arrive after the page has. */
const ChartSamples = lazy(() => import("../components/ChartSamples"));

/** The charts, drawn by the components this page is built from, in this page's brand. */
export function Charts() {
  return (
    <section className="section" id="charts">
      <div className="wrap">
        <div className="section__head">
          <span className="eyebrow">Charts</span>
          <div className="section__head-text">
            <h2 className="title">From a spreadsheet to a dashboard</h2>
            <p className="lead">Give Zengin a CSV. It works out what the columns mean, picks the chart, does the sums and writes one page that opens anywhere, in your brand.</p>
          </div>
        </div>
        <div className="system">
          <div className="system__copy">
            <p>
              <strong>One command.</strong> <code>npx zengin show sales.csv --board</code> writes a dashboard with filters, a date range, a comparison and printing. In Claude Code, the
              plugin runs it when you say &ldquo;show me this data&rdquo;.
            </p>
            <p>
              <strong>No model does the arithmetic.</strong> The rules are fixed, so the same file gives the same page every time.
            </p>
            <p>
              <strong>It refuses charts that mislead.</strong> Prices added together, two currencies in one total, bars that do not start at zero: it says why, and what to draw
              instead.
            </p>
            <p>
              <strong>Or use the components.</strong> Lines, bars, shares, donuts, scatters, maps and a live board, in React, with no charting library underneath.
            </p>
            <div className="hero__actions">
              <Button asChild tone="primary">
                <a href="/docs/charts/">See every chart</a>
              </Button>
              <Button asChild variant="soft">
                <a href="/docs/refusals/">What it refuses</a>
              </Button>
            </div>
          </div>
          <div className="specimen charts-specimen">
            <Suspense fallback={null}>
              <ChartSamples />
            </Suspense>
          </div>
        </div>
      </div>
    </section>
  );
}
