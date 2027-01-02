import type { Decorator, Preview } from "@storybook/react-vite";
import type { ReactNode } from "react";
import "../src/styles/index.css";

const surface = (theme: string, story: ReactNode) => (
  <div
    key={theme}
    data-theme={theme}
    style={{
      minWidth: 0,
      minHeight: "100%",
      padding: "var(--spacing-6)",
      background: "var(--color-surface)",
      color: "var(--color-text)",
      fontFamily: "var(--font-sans)",
    }}
  >
    {story}
  </div>
);

/**
 * Every story renders inside a themed surface. The toolbar switches `data-theme`, which is exactly how a
 * consumer switches a page or a subtree, so what the story shows is what the token system does. Until the
 * toolbar is used, a story shows what its `theme` parameter asks for: the charts show light and dark at once.
 */
const withTheme: Decorator = (Story, context) => {
  const theme = (context.globals["theme"] as string) || (context.parameters["theme"] as string | undefined) || "light";
  // Menus and popovers open at the end of the page, outside the surface, so the page needs the theme as well.
  document.body.dataset["theme"] = theme === "dark" ? "dark" : "light";
  if (theme !== "both") return surface(theme, <Story />);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 30rem), 1fr))" }}>
      {surface("light", <Story />)}
      {surface("dark", <Story />)}
    </div>
  );
};

const preview: Preview = {
  globalTypes: {
    theme: {
      description: "Zengin theme",
      toolbar: {
        title: "Theme",
        icon: "mirror",
        items: [
          { value: "light", title: "Light" },
          { value: "dark", title: "Dark" },
          { value: "both", title: "Light and dark" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: "" },
  decorators: [withTheme],
  parameters: {
    backgrounds: { disable: true },
    controls: { expanded: true },
    a11y: { test: "error" },
    options: { storySort: { method: "alphabetical" } },
  },
};

export default preview;
