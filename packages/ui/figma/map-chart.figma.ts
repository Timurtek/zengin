// url=https://www.figma.com/design/CgJCRr7JbqYHm4U5WEtH1z/Zengin-Design-System?node-id=82-158
// component=MapChart
// Generated from zengin/components.json by `zengin figma connect`. The Figma component's properties are
// named like the props; the values are the manifest's, title-cased.

import figma from "figma"

const area = figma.selectedInstance.getEnum("Area", {
  "Us states": "us-states",
  "World": "world",
})
const label = figma.selectedInstance.getString("Label")
const showTable = figma.selectedInstance.getBoolean("Show table")
const ariaLabel = figma.selectedInstance.getString("Aria label")

export default {
  id: "MapChart",
  imports: ["import { MapChart } from \"@zenginui/ui\";"],
  example: figma.code`<MapChart${figma.helpers.react.renderProp("area", area)}${figma.helpers.react.renderProp("label", label)}${figma.helpers.react.renderProp("showTable", showTable)}${figma.helpers.react.renderProp("aria-label", ariaLabel)}/>`,
  metadata: { nestable: true },
}
