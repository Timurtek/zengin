import { LineChart, MapChart } from "@zenginui/ui";

const USD = { currency: "USD" } as const;

/** Sample data, and labelled as such. */
export default function ChartSamples() {
  return (
    <>
      <div className="specimen__group">
        <span className="specimen__label">Revenue by month, sample data</span>
        <LineChart
          aria-label="Revenue by month, this year against last year, sample data"
          area
          height={220}
          labels={["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug"]}
          series={[
            { name: "This year", values: [31200, 33800, 32900, 38400, 41200, 39700, 44100, 48600] },
            { name: "Last year", compare: true, values: [28100, 29400, 30200, 31800, 33500, 34200, 34900, 36300] },
          ]}
          format={USD}
        />
      </div>
      <div className="specimen__group">
        <span className="specimen__label">Sales by state, sample data</span>
        <MapChart
          aria-label="Sales by state, sample data"
          area="us-states"
          label="Sales"
          format={USD}
          places={Object.entries({ CA: 61300, TX: 48200, NY: 39800, FL: 33100, IL: 21400, WA: 19800, CO: 15200, GA: 14900, MA: 14100, PA: 13800, NJ: 12100, NC: 12600, OH: 11200, AZ: 10400, MI: 9800, VA: 9300, OR: 8900, MN: 7600, TN: 7100, WI: 6100, UT: 5600, MO: 5200, NV: 4900, LA: 3900 }).map(([place, value]) => ({ place, value }))}
        />
      </div>
    </>
  );
}
