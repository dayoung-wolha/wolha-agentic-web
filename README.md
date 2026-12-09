# Wolha 月下 — an open agentic reading room

**Live site:** https://dayoung-wolha.github.io/wolha-agentic-web/

Wolha is a free Saju (四柱, Korean Four Pillars) and tarot reading room built as an
**open agentic website**: a public JSON agent network, a browser runtime, and a page whose own
engines the agents read through tools.

The point of the project is a division of labour that agentic sites usually get wrong:

| | Who does it | Why it matters |
| --- | --- | --- |
| The chart | this page's own astronomy engine (`engine.js`) | a model cannot make up a pillar, a solar term or an element count |
| The cards | this page's own 22-card deck and shuffle | the spread is drawn, not invented |
| The reading | three agents, each with one job | interpretation is what a language model is actually good at |
| The key | the visitor | the site pays for no model calls and holds no API key |

Everything runs in the visitor's browser. There is no agent server, no database and no
account. The published network file — instructions included — is public by design, as the
spec requires.

Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/)
(Cognizant AI Lab × MIT Media Lab NANDA × Mozilla Otari × AWS), against
[Worldwide Agentic Web MVP Profile 0.3](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md).

---

## Try it

1. Open the live site.
2. Compute a chart and draw three cards — this part needs no key. It is the page's own code.
3. Open **⚙ AI model settings**, choose **Otari** (the default router), paste an API key,
   and press **Save and start**.
   - Hackathon registrants can claim free Otari credits; any OpenAI-compatible key works too
     (OpenAI, OpenRouter, LiteLLM, Gemini through an OpenAI-compatible endpoint).
4. Ask: *"Read my chart. I was born on 1999-01-08 at 07:30, solar calendar."*
   or *"Draw three cards about my career."*

**Without a key.** The page's own reading room — the chart, the five elements and the cards —
needs no key at all, and it is the part that must never be guessed. Only the chat needs a
model. (The runtime also has a deterministic mock router for sites whose manifest declares
`"mock": true`; this site does not, because a published site should always answer from a
real model.)

**Your key.** The key stays in this origin's browser storage and is sent only to the provider
you pick. On `localhost` the runtime additionally mirrors it into a cookie for convenience;
clear the setup (**Delete setup**) and close the tab when you are done trying it.

---

## The agent network

`agent-manifest.json` → `wolha_saju_tarot.network.json` (built from `wolha_saju_tarot.hocon`).

| Agent | Role | What it does |
| --- | --- | --- |
| `wolha_concierge` | front agent | takes the question, collects the birth date/time/calendar, routes the work |
| `saju_analyst` | specialist | calls `website_compute_saju_chart`, reads the pillars, day master, elements and strength |
| `tarot_reader` | specialist | calls `website_draw_tarot_cards`, reads the three positions |
| `report_writer` | specialist | joins both answers and calls `website_publish_reading` to put the reading on the page |

Delegation is plain `request`-text delegation (no AAOSA), and each specialist is told which
tools are its job. A full reading is roughly: concierge → analyst → reader → writer.

### Site actions (the page's own capabilities, as model tools)

| Action | Effect | What it does |
| --- | --- | --- |
| `get_site_state` | read | today's date, what is already on the page, the topics and limits, the site's facts |
| `compute_saju_chart` | read | the Four Pillars calculation; pure, changes nothing on the page |
| `draw_tarot_cards` | read | a three-card spread for one topic; pure |
| `publish_reading` | write | puts the written reading on the page and keeps it in this browser (the visitor can clear it) |

`publish_reading` runs without a confirmation dialog because the visitor can undo it on the
page. The site has no irreversible action, so it never asks for a model action to be
confirmed.

### Callable by other agentic websites

`bridge/bridge-actions.js` shares the two calculators with **any** origin (`"*"`): both are
pure functions of the caller's own input and return only what this page would show, so another
agentic website can compute a real chart or draw a real spread instead of describing one.
The bridge frame runs this site's own code and holds no visitor data.

---

## Spec conformance

| Requirement | Where |
| --- | --- |
| Public manifest index | [`agent-manifest.json`](agent-manifest.json) |
| Public, resolved network definition (data-only JSON, Neuro SAN data model) | [`wolha_saju_tarot.network.json`](wolha_saju_tarot.network.json) |
| Browser runtime | [`runtime/`](runtime/) — the reference patched nsdeploy runtime, copied unchanged |
| Interface for users (and for agents) | the reading room plus the assistant in [`index.html`](index.html) |
| LLM and key configuration | the runtime's **⚙ AI model settings** (BYOK; publisher-funded router supported by the manifest) |
| Peer linking handshake | [`bridge/action-bridge.html`](bridge/action-bridge.html), [`bridge/agent-manifest.json`](bridge/agent-manifest.json) |
| Discovery files | [`.well-known/nsdeploy.json`](.well-known/nsdeploy.json), [`.well-known/nsdeploy-agent.json`](.well-known/nsdeploy-agent.json), [`agent-mcp.json`](agent-mcp.json) |
| Open source | [MIT](LICENSE) (runtime: Apache 2.0) |
| Network URL | `https://dayoung-wolha.github.io/wolha-agentic-web/wolha_saju_tarot` |

The site is static: no server code, no build step for the page itself. It is deployed on
GitHub Pages with `.nojekyll`, and GitHub Pages answers with
`access-control-allow-origin: *`, which is what lets another origin fetch the public files.

---

## How the chart is computed

`engine.js`, shared with the author's [Wolha web app](https://litt.ly/wolha.saju):

- **Year pillar** changes at 立春 (Feb 4-ish), not January 1.
- **Month pillar** follows the twelve solar terms, from the sun's apparent longitude
  (Meeus low-precision solar position, ±10 minutes).
- **Day pillar** runs on the 60-day cycle from the Julian day number; the 23:00–00:59 hour
  counts as the next day, as Korean practice does.
- **Hour pillar** is left out when the visitor does not know their birth time (six characters
  instead of eight), and the reading says so.
- **Lunar input** uses Korean lunar calendar tables (KASI data, MIT) so a lunar birthday
  converts locally.
- **Local time**: Korea's UTC+8:30 period (1954-03-21 – 1961-08-09) is handled; there is no
  true-solar-time correction, which is a deliberate limit stated on the page.
- **Strength** (신강/중화/신약) is a coarse support-versus-drain score, not a full
  interpretation; the agents are told to read it as a tendency.

## How the cards are drawn

22 Major Arcana with upright and reversed meanings, three positions per topic
(love, reunion, money, today). A fresh Fisher–Yates shuffle per draw, about a third of draws
reversed, all in the browser. The English one-line reading on each card was written for this
project; the longer Korean text comes from the deck.

---

## Privacy

- The birth date and time are calculated **in the page**. No request carries them for a
  calculation.
- When you ask an agent for a reading, the details you gave and the page data the agents read
  go to **the LLM provider you configured** — that is what the reading is.
- A published reading is kept in `localStorage` on this origin only, at most the last ten.
  **Clear this reading** removes it from the page; clearing site data removes the rest.
- No analytics, no third-party scripts, no fonts from another origin.

## Limitations (honest list)

- A reading is for reflection. It is not medical, legal or financial advice, and the network is
  instructed to refuse lottery numbers, guaranteed dates and certainties.
- `write` actions run without a confirmation dialog in this runtime (the patched reference
  runtime's behaviour). This site's only write is a reading the visitor can clear.
- Every agent is offered every `website_*` tool; specialists are scoped by their instructions,
  not by the runtime.
- The chart is astronomy plus a coarse strength score; a professional reader would weigh far
  more (interactions, luck cycles, the hour's role). The site says this on the page.
- Model calls cost the visitor money; a full reading is four to six calls.

---

## Run it locally

```shell
# any static server that sends the CORS header on the public files
node <path-to-agentic-web>/skills/agentify-website/scripts/serve_site.mjs . --port 8080
# or, for the page alone (no CORS, so other sites cannot call it):
python3 -m http.server 8080
```

Then open http://127.0.0.1:8080/.

Rebuild the network after editing the `.hocon` or the manifest:

```shell
node <path-to-agentic-web>/skills/agentify-website/scripts/build_network.mjs \
  wolha_saju_tarot.hocon --manifest agent-manifest.json
```

## Layout

```text
index.html                       the reading room + the assistant mount
styles.css                       page styles and the runtime's palette
app.js                           the page object: chart, cards, published reading
engine.js                        Saju (solar terms, pillars, elements) and the tarot deck
vendor/korean-lunar-calendar.min.js  lunar ↔ solar tables (MIT, KASI data)
site-actions.js                  wraps the page's operations as agent tools
site.js                          boots the runtime, greets, handles consent cards
wolha_saju_tarot.hocon           source of truth for the network
wolha_saju_tarot.network.json    generated — do not edit by hand
agent-manifest.json              the site's public index
agent-mcp.json, .well-known/     generated discovery files
bridge/                          how other agentic sites call this one
runtime/                         browser runtime (Apache 2.0, unchanged copy)
screenshots/                     the images used in the submission
```

## Credits

- Page, network and interpretation design: Dayoung Son (Wolha 月下).
- Browser runtime: [nsdeploy](https://github.com/cognizant-ai-lab/nsdeploy), Apache 2.0,
  as patched and published in [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web).
- Lunar calendar tables: Korea Astronomy and Space Science Institute data, MIT.
- Built against the Worldwide Agentic Web MVP spec by Cognizant AI Lab.
