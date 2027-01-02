// url=https://www.figma.com/design/CgJCRr7JbqYHm4U5WEtH1z/Zengin-Design-System?node-id=82-136
// component=BarChart
// Generated from zengin/components.json by `zengin figma connect`. The Figma component's properties are
// named like the props; the values are the manifest's, title-cased.

import figma from "figma"

const showGrid = figma.selectedInstance.getBoolean("Show grid")
const showAxis = figma.selectedInstance.getBoolean("Show axis")
const stacked = figma.selectedInstance.getBoolean("Stacked")
const share = figma.selectedInstance.getBoolean("Share")
const showTable = figma.selectedInstance.getBoolean("Show table")
const ariaLabel = figma.selectedInstance.getString("Aria label")
const joined = figma.selectedInstance.getBoolean("Joined")
const cursor = figma.selectedInstance.getString("Cursor")

export default {
  id: "BarChart",
  imports: ["import { BarChart } from \"@zenginui/ui\";"],
  example: figma.code`<BarChart${figma.helpers.react.renderProp("showGrid", showGrid)}${figma.helpers.react.renderProp("showAxis", showAxis)}${figma.helpers.react.renderProp("stacked", stacked)}${figma.helpers.react.renderProp("share", share)}${figma.helpers.react.renderProp("showTable", showTable)}${figma.helpers.react.renderProp("aria-label", ariaLabel)}${figma.helpers.react.renderProp("joined", joined)}${figma.helpers.react.renderProp("cursor", cursor)}/>`,
  metadata: { nestable: true },
}
