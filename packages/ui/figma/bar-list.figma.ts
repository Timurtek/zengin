// url=https://www.figma.com/design/CgJCRr7JbqYHm4U5WEtH1z/Zengin-Design-System?node-id=82-138
// component=BarList
// Generated from zengin/components.json by `zengin figma connect`. The Figma component's properties are
// named like the props; the values are the manifest's, title-cased.

import figma from "figma"

const higherIsBetter = figma.selectedInstance.getBoolean("Higher is better")
const ariaLabel = figma.selectedInstance.getString("Aria label")

export default {
  id: "BarList",
  imports: ["import { BarList } from \"@zenginui/ui\";"],
  example: figma.code`<BarList${figma.helpers.react.renderProp("higherIsBetter", higherIsBetter)}${figma.helpers.react.renderProp("aria-label", ariaLabel)}/>`,
  metadata: { nestable: true },
}
