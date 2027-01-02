// url=https://www.figma.com/design/CgJCRr7JbqYHm4U5WEtH1z/Zengin-Design-System?node-id=26-75
// component=LineChart
// Generated from zengin/components.json by `zengin figma connect`. The Figma component's properties are
// named like the props; the values are the manifest's, title-cased.

import figma from "figma"

const area = figma.selectedInstance.getBoolean("Area")
const curve = figma.selectedInstance.getEnum("Curve", {
  "Linear": "linear",
  "Smooth": "smooth",
})
const baseline = figma.selectedInstance.getEnum("Baseline", {
  "Auto": "auto",
  "Zero": "zero",
})
const partial = figma.selectedInstance.getBoolean("Partial")
const peak = figma.selectedInstance.getBoolean("Peak")
const endLabels = figma.selectedInstance.getBoolean("End labels")
const showGrid = figma.selectedInstance.getBoolean("Show grid")
const showAxis = figma.selectedInstance.getBoolean("Show axis")
const showTable = figma.selectedInstance.getBoolean("Show table")
const ariaLabel = figma.selectedInstance.getString("Aria label")
const stacked = figma.selectedInstance.getBoolean("Stacked")
const share = figma.selectedInstance.getBoolean("Share")
const cursor = figma.selectedInstance.getString("Cursor")

export default {
  id: "LineChart",
  imports: ["import { LineChart } from \"@zenginui/ui\";"],
  example: figma.code`<LineChart${figma.helpers.react.renderProp("area", area)}${figma.helpers.react.renderProp("curve", curve)}${figma.helpers.react.renderProp("baseline", baseline)}${figma.helpers.react.renderProp("partial", partial)}${figma.helpers.react.renderProp("peak", peak)}${figma.helpers.react.renderProp("endLabels", endLabels)}${figma.helpers.react.renderProp("showGrid", showGrid)}${figma.helpers.react.renderProp("showAxis", showAxis)}${figma.helpers.react.renderProp("showTable", showTable)}${figma.helpers.react.renderProp("aria-label", ariaLabel)}${figma.helpers.react.renderProp("stacked", stacked)}${figma.helpers.react.renderProp("share", share)}${figma.helpers.react.renderProp("cursor", cursor)}/>`,
  metadata: { nestable: true },
}
