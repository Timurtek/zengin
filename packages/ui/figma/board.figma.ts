// url=https://www.figma.com/design/CgJCRr7JbqYHm4U5WEtH1z/Zengin-Design-System?node-id=85-501
// component=Board
// Generated from zengin/components.json by `zengin figma connect`. The Figma component's properties are
// named like the props; the values are the manifest's, title-cased.

import figma from "figma"

const title = figma.selectedInstance.getString("Title")
const status = figma.selectedInstance.getEnum("Status", {
  "Ready": "ready",
  "Loading": "loading",
  "Error": "error",
})
const source = figma.selectedInstance.getString("Source")
const saveInUrl = figma.selectedInstance.getBoolean("Save in url")

export default {
  id: "Board",
  imports: ["import { Board } from \"@zenginui/ui\";"],
  example: figma.code`<Board${figma.helpers.react.renderProp("title", title)}${figma.helpers.react.renderProp("status", status)}${figma.helpers.react.renderProp("source", source)}${figma.helpers.react.renderProp("saveInUrl", saveInUrl)}/>`,
  metadata: { nestable: true },
}
