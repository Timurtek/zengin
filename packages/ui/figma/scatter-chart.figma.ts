// url=https://www.figma.com/design/CgJCRr7JbqYHm4U5WEtH1z/Zengin-Design-System?node-id=82-151
// component=ScatterChart
// Generated from zengin/components.json by `zengin figma connect`. The Figma component's properties are
// named like the props; the values are the manifest's, title-cased.

import figma from "figma"

const xLabel = figma.selectedInstance.getString("X label")
const yLabel = figma.selectedInstance.getString("Y label")
const showTable = figma.selectedInstance.getBoolean("Show table")
const ariaLabel = figma.selectedInstance.getString("Aria label")

export default {
  id: "ScatterChart",
  imports: ["import { ScatterChart } from \"@zenginui/ui\";"],
  example: figma.code`<ScatterChart${figma.helpers.react.renderProp("xLabel", xLabel)}${figma.helpers.react.renderProp("yLabel", yLabel)}${figma.helpers.react.renderProp("showTable", showTable)}${figma.helpers.react.renderProp("aria-label", ariaLabel)}/>`,
  metadata: { nestable: true },
}
