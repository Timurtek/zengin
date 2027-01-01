/**
 * The privacy page, at /privacy/. What it says has to match what the code sends: src/measure.ts, site/errors.ts
 * src/feedback.tsx and packages/engine/src/telemetry.ts. Change one of those and this page changes with it.
 *
 * It lives outside src/ because src/ is also the marketing template, and a project made from it has a privacy
 * policy of its own to write. It sends no pageview.
 */
import "@zenginui/ui/styles.css";
import "../src/theme/brand.css";
import "../src/site.css";
import "./privacy.css";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Tooltip } from "@zenginui/ui";
import { REPO } from "../src/content";
import { Footer } from "../src/sections/Footer";
import { Nav } from "../src/sections/Nav";

type Theme = "light" | "dark";

const CONTACT = "https://timurtek.com/contact";

/** The feedback form is only in builds that have somewhere to send it, so what the page says about it is too. */
const HAS_FEEDBACK = Boolean(import.meta.env.VITE_FEEDBACK_ENDPOINT);

/** The same theme handling as the other pages. */
function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => {
    const stamped = document.documentElement.dataset.theme;
    if (stamped === "light" || stamped === "dark") return stamped;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("zengin-theme", theme);
    } catch {
      // Private mode or blocked storage: the choice still applies for this visit.
    }
  }, [theme]);
  return [theme, () => setTheme((t) => (t === "light" ? "dark" : "light"))];
}

function Out({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

function Privacy() {
  return (
    <>
      <section className="section section--opening" id="privacy">
        <div className="wrap">
          <div className="section__head">
            <span className="eyebrow">Privacy</span>
            <div className="section__head-text">
              <h1 className="title">What Zengin collects</h1>
              <p className="lead">
                This site has no accounts, no ads and no tracking cookies. The tools check your code on your own machine and never send it anywhere. This page lists
                everything that does leave your browser or your terminal.
              </p>
              <p className="lead">Last updated January 1, 2027. Zengin is made by Timurtek.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="details">
        <div className="wrap">
          <div className="section__head">
            <span className="eyebrow">Details</span>
            <div className="privacy">
              <h2>Visiting this site</h2>
              <p>
                <strong>Usage counts.</strong> The home page and the Why page can count page views and presses of the copy buttons on code blocks. Each count carries the
                page&rsquo;s address, the site that linked to you, and your browser, device type and screen size. A copied create command also carries the template and
                theme it names. There is no id that follows you from one page to the next.
              </p>
              <p>
                <strong>Error reports.</strong> If a page breaks, it can send the error message, where in our code it happened, the page&rsquo;s address and your browser,
                so the fault can be fixed. The documentation does this too.
              </p>
              <p>
                Both go to PostHog in the United States. PostHog also records the IP address a request comes from, and works out an approximate location from it. We keep
                these events for 12 months. Either kind can be switched off on our side at any time; this is what is sent when they are on.
              </p>
              <p>
                <strong>Saying no.</strong> If your browser sends Do Not Track, neither is sent. Global Privacy Control turns off the usage counts.
              </p>

              {HAS_FEEDBACK && (
                <>
                  <h2 id="feedback-form">Sending feedback</h2>
                  <p>
                    The form at the foot of each page sends us your message, the page you sent it from and, if you give one, your email address. Nothing is sent until you
                    press Send feedback. Like any web request, it also carries your IP address and browser.
                  </p>
                  <p>
                    <strong>Your email address is optional, and we use it only to reply to that message.</strong> It is stored apart from the message, and it never goes to
                    PostHog, Discord or an AI tool. Please leave it out of the message itself.
                  </p>
                  <p>
                    Your message goes to a system we run ourselves. A notice with its text is posted to our Discord, and we may use an AI tool, Anthropic&rsquo;s Claude, to
                    help us act on it and draft a reply. A person sends every reply. PostHog can count that a message was sent, and nothing about what it said.
                  </p>
                  <p>We keep messages and email addresses until you ask us to delete them, or until we no longer need them.</p>
                </>
              )}

              <h2>What your browser stores</h2>
              <p>One setting: whether you chose the light or the dark theme. It stays in your browser and is not sent to us.</p>

              <h2>Companies that handle requests</h2>
              <ul>
                <li>
                  <strong>Vercel</strong> hosts the site and the component registry, so it sees the IP address and browser of each request. (
                  <Out href="https://vercel.com/legal/privacy-policy">Vercel&rsquo;s policy</Out>)
                </li>
                <li>
                  <strong>Google Fonts</strong> serves the typefaces, so Google sees the IP address and browser that ask for them. (
                  <Out href="https://developers.google.com/fonts/faq/privacy">Google Fonts and privacy</Out>)
                </li>
                <li>
                  <strong>PostHog</strong> receives the usage counts and error reports above. (<Out href="https://posthog.com/privacy">PostHog&rsquo;s policy</Out>)
                </li>
              </ul>
              <p>We do not sell this information or use it for advertising.</p>

              <h2>Using the tools</h2>
              <p>
                The CLI, the editor hook and the MCP server run on your machine. Commands that create a project or add a component download files from this site&rsquo;s
                registry, which is an ordinary web request.
              </p>
              <p>
                <strong>Usage counts are off unless you say yes.</strong> The CLI asks once, and pressing Enter means no. After a yes, the tools send counts such as
                &ldquo;a check finished, with 3 violations&rdquo;, with the tool&rsquo;s name and version and a random id made on your machine. They never send code, file
                paths, or the names of files, projects or packages. They send nothing in CI or when <code>DO_NOT_TRACK</code> is set.
              </p>
              <p>
                These counts also go to PostHog, which records the IP address but is told not to look up a location from it. They are kept for 12 months. Run{" "}
                <code>zengin telemetry off</code> to stop them and delete the id. The{" "}
                <Out href={`${REPO}/blob/main/docs/telemetry.md`}>telemetry page</Out> lists every event.
              </p>

              <h2>Questions and deletion</h2>
              <p>
                <Out href={CONTACT}>Get in touch through timurtek.com</Out> to ask what we hold or to have it deleted. Site visits carry no id, so we usually cannot tell
                which are yours. {HAS_FEEDBACK && "For a feedback message, tell us roughly when you sent it and what it said. "}For counts from the tools, run <code>zengin telemetry</code> first: it shows where your id is stored. Send us that id before you turn
                telemetry off.
              </p>

              <h2>Changes</h2>
              <p>
                When what we collect changes, this page changes with it, and so does the date at the top. Every version is in the{" "}
                <Out href={`${REPO}/commits/main/examples/marketing-site/site/privacy.tsx`}>public history</Out>.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function Page() {
  const [theme, toggle] = useTheme();
  return (
    <Tooltip.Provider>
      <div className="site">
        <Nav theme={theme} onToggleTheme={toggle} />
        <main>
          <Privacy />
        </main>
        <Footer />
      </div>
    </Tooltip.Provider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
