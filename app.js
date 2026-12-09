/* ============================================================
   Wolha 月下 — the reading room page
   ------------------------------------------------------------
   This module is the site's own product code. It keeps the page
   state, renders the chart, the cards and the written reading, and
   exposes one method per operation.

   The agents in wolha_saju_tarot.hocon read this page through
   site-actions.js. site-actions.js only wraps these methods, so the
   page's buttons and the agents follow exactly the same rules.

   No birth data leaves the browser for a calculation: engine.js runs
   the astronomy and the deck locally.
   ============================================================ */
import { SajuEngine } from "./engine.js";

const E = SajuEngine;

/* ---------- small tables ---------- */

// Element names as the page writes them. The engine keys are Korean.
const ELEMENT_EN = { 목: "Wood", 화: "Fire", 토: "Earth", 금: "Metal", 수: "Water" };
const ELEMENT_HANJA = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
const ELEMENTS = ["목", "화", "토", "금", "수"];

const PILLAR_POSITION = ["Year", "Month", "Day", "Hour"];

// One line per element for the day master, written once so the page and a
// model reading use the same words.
const DAY_MASTER_NOTE = {
  목: "Wood grows, plans and pushes forward — a builder who needs room to spread.",
  화: "Fire warms, performs and draws people — quick to start, quick to spend.",
  토: "Earth holds, settles and endures — steady, loyal, and slow to change course.",
  금: "Metal cuts, decides and finishes — clear standards, little patience for fog.",
  수: "Water flows, listens and finds the low path — adaptable, deep, hard to pin down.",
};

const STRENGTH_EN = { 신강: "strong", 중화: "balanced", 신약: "soft" };
const STRENGTH_NOTE = {
  신강: "The chart holds more support than drain: your own voice wins in a contest of opinions.",
  중화: "Support and drain are close: you move well with what the moment offers.",
  신약: "The chart drains more than it holds: company, rest and structure carry you further than force.",
};

const TOPIC_EN = {
  love: { title: "Love · what someone feels", positions: ["Your heart now", "What they feel", "Where it is going"] },
  reunion: { title: "Reunion · contact and return", positions: ["Why you are holding on", "Their side", "Whether it returns"] },
  money: { title: "Money · work and income", positions: ["Your money now", "What is blocking it", "The next opening"] },
  today: { title: "Today · the next move", positions: ["Where you stand", "What is coming", "What to do"] },
};

const BAND_EN = { good: "favourable", mild: "gently rising", flat: "on hold", hard: "steady the pace" };

// Short English readings for the 22 Major Arcana, by card number (upright, reversed).
// The longer Korean text comes from the deck in engine.js and stays on the card.
const CARD_EN = {
  0: ["A blank page: move before the plan is perfect.", "Preparing forever: start small instead."],
  1: ["The tools are already in your hands. Use them today.", "Too many ideas, scattered effort: keep one."],
  2: ["Something is still hidden: wait and watch.", "You are ignoring your own intuition, or hiding information."],
  3: ["What you tend comes back. Care for the people close to you.", "You give more than you keep: fill yourself first."],
  4: ["Structure and a clear rule of order move this.", "Control for its own sake is blocking the way."],
  5: ["Ask someone who has already done it.", "The usual way is not your way this time."],
  6: ["A real choice between two honest options.", "Indecision: you are splitting your own heart."],
  7: ["Momentum: go straight at the goal.", "Speed without direction: steer before you push."],
  8: ["Patience beats force here.", "You are forcing what needs time."],
  9: ["Step back and think alone for a while.", "Withdrawal has gone on too long: come back out."],
  10: ["The turn is coming. Ride it instead of resisting it.", "A turn you cannot control: stop gripping it."],
  11: ["Weigh it fairly. The truth is already visible.", "One side is carrying more than its share."],
  12: ["See it from the other side before you move.", "Waiting has become avoidance."],
  13: ["One chapter ends cleanly. Let it.", "You are holding on to what already ended."],
  14: ["Blend and pace: the middle is the answer.", "Too much of one thing, too little of another."],
  15: ["Something has a hold on you. Name it.", "The hold is loosening: keep pulling away."],
  16: ["A sudden break shows what was not solid.", "A shake that passes: repair it, do not panic."],
  17: ["Quiet hope returns. Keep going.", "Hope is low: rest, then try again."],
  18: ["Not everything is visible yet. Do not conclude.", "The fog thins: one more fact before you decide."],
  19: ["Clear and open: show yourself.", "The light is there but delayed. Be patient."],
  20: ["A call to a bigger decision: answer it.", "You hear the call but keep postponing."],
  21: ["A cycle completes: step into the next.", "One last piece is missing: finish it."],
};

const MAX_BODY = 6000;
const STORE_KEY = "wolha.readings.v1";
const DATE_MIN = "1900-01-01";
const DATE_MAX = "2027-12-31";

/* ---------- helpers ---------- */

function today() {
  // Read the clock each time: the page may stay open past midnight.
  const now = new Date();
  const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const long = now.toLocaleDateString("en-GB", { weekday: "short", year: "numeric", month: "short", day: "numeric" });
  return { iso, long };
}

function parseDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || "").trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const probe = new Date(Date.UTC(y, mo - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) return null;
  if (y < 1900 || y > 2027) return null;
  return { y, m: mo, d };
}

function parseTime(value) {
  // Accepts 07:30, 7:30, 0730 and 730 — people type birth times every which way.
  const text = String(value || "").trim();
  if (!text) return null;
  const m = /^(\d{1,2})\s*[:.]?\s*(\d{2})$/.exec(text);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return { h, m: mi };
}

// The twelve double-hours: 23:00–00:59 is the rat hour (子), and so on.
function hourBranchIndex(time) {
  if (!time) return null;
  return Math.floor((time.h + 1) / 2) % 12;
}

function elName(key) {
  return ELEMENT_EN[key] || key;
}

/* ---------- the page ---------- */

class WolhaPage {
  constructor() {
    this.state = {
      chart: null, // the last chart shown, as plain data
      cards: null, // the last spread shown
      reading: null, // the last written reading
      version: 0,
    };
  }

  /* ----- reading the page ----- */

  /**
   * Return a fresh copy of what the page currently holds.
   * Read by website_get_site_state; leaves out nothing a visitor typed into a field.
   */
  getState() {
    const t = today();
    const chart = this.state.chart;
    const cards = this.state.cards;
    const reading = this.state.reading;
    return {
      today: t,
      hasChart: !!chart,
      hasCards: !!cards,
      hasReading: !!reading,
      chart: chart
        ? {
            birth: chart.birth,
            ganji: chart.pillars.map((p) => p.ganji).join(" "),
            dayMaster: chart.dayMaster.label,
            elements: chart.elements.share,
            strength: chart.strength.label,
          }
        : null,
      cards: cards
        ? { topic: cards.topic.key, labels: cards.cards.map((c) => c.label) }
        : null,
      reading: reading ? { headline: reading.headline, savedAt: reading.savedAt, chars: reading.body.length } : null,
      savedReadings: this.history().length,
      topics: Object.keys(TOPIC_EN).map((key) => ({ key, title: TOPIC_EN[key].title, positions: TOPIC_EN[key].positions })),
      limits: { birthDate: `${DATE_MIN} to ${DATE_MAX}`, birthTime: "HH:MM, optional", maxBodyChars: MAX_BODY },
      pageFacts: {
        site: "Wolha 月下 — a free reading room for Korean Saju and tarot.",
        engine: "The chart and the deck are computed by this page's own code; nothing is sent to a server to calculate them.",
        liveReading: "A live, human tarot consultation is sold separately at https://litt.ly/wolha.saju (Korean).",
        disclaimer: "Readings are for reflection, not medical, legal or financial advice.",
      },
    };
  }

  /* ----- 1. the chart (a pure calculation) ----- */

  /**
   * Compute a Four Pillars chart. Pure: it changes nothing on the page.
   * Read by website_compute_saju_chart; the page's own button calls it too.
   *
   * @param {{birthDate: string, birthTime?: string, calendar?: string, gender?: string}} args
   * @returns {object} the chart, or {ok: false, reason, field}
   */
  computeChart(args) {
    const birth = parseDate(args && args.birthDate);
    if (!birth) {
      return { ok: false, reason: `Give the birth date as YYYY-MM-DD between ${DATE_MIN} and ${DATE_MAX}.`, field: "birthDate" };
    }
    const rawTime = args && args.birthTime ? String(args.birthTime).trim() : "";
    const time = parseTime(rawTime);
    if (rawTime && !time) {
      return { ok: false, reason: "Give the birth time as HH:MM (24-hour), or leave it empty.", field: "birthTime" };
    }
    const calendar = args && args.calendar === "lunar" ? "lunar" : "solar";
    if (calendar === "lunar" && typeof globalThis.KoreanLunarCalendar === "undefined") {
      return { ok: false, reason: "The lunar calendar table did not load. Enter the solar date instead.", field: "calendar" };
    }
    const gender = args && (args.gender === "female" || args.gender === "male") ? args.gender : "";

    const natal = E.natal({
      y: birth.y,
      m: birth.m,
      d: birth.d,
      lunar: calendar === "lunar",
      leap: false,
      hourBranch: hourBranchIndex(time),
    });
    if (!natal || natal.error) {
      return { ok: false, reason: natal && natal.error ? natal.error : "That date could not be converted. Check the calendar and the date.", field: "birthDate" };
    }

    const pillars = natal.pillars.map((p, i) => {
      if (p.stem === null || p.branch === null) {
        return { position: PILLAR_POSITION[i], known: false, ganji: "—", hangul: "—", stem: null, branch: null };
      }
      return {
        position: PILLAR_POSITION[i],
        known: true,
        ganji: `${E.STEMS_H[p.stem]}${E.BRANCHES_H[p.branch]}`,
        hangul: `${E.STEMS[p.stem]}${E.BRANCHES[p.branch]}`,
        stem: { char: E.STEMS_H[p.stem], reading: E.STEMS[p.stem], element: elName(E.STEM_EL[p.stem]) },
        branch: { char: E.BRANCHES_H[p.branch], reading: E.BRANCHES[p.branch], element: elName(E.BRANCH_EL[p.branch]) },
      };
    });

    const share = {};
    ELEMENTS.forEach((key) => {
      share[elName(key)] = Math.round((natal.ratio[key] || 0) * 10) / 10;
    });
    const counts = {};
    ELEMENTS.forEach((key) => {
      counts[elName(key)] = natal.counts[key] || 0;
    });
    const missing = ELEMENTS.filter((key) => !natal.counts[key]).map(elName);
    const strongest = ELEMENTS.reduce((a, b) => (natal.counts[b] > natal.counts[a] ? b : a), ELEMENTS[0]);
    const weakest = ELEMENTS.reduce((a, b) => (natal.counts[b] < natal.counts[a] ? b : a), ELEMENTS[0]);

    const dayKey = E.STEM_EL[natal.dayStem];
    const polarity = natal.dayStem % 2 === 0 ? "yang" : "yin";
    const strengthKey = natal.strength;

    const chart = {
      ok: true,
      birth: {
        date: `${natal.solar.y}-${String(natal.solar.m).padStart(2, "0")}-${String(natal.solar.d).padStart(2, "0")}`,
        solarDate: `${natal.solar.y}-${String(natal.solar.m).padStart(2, "0")}-${String(natal.solar.d).padStart(2, "0")}`,
        lunar: natal.lunar ? `${natal.lunar.year}-${String(natal.lunar.month).padStart(2, "0")}-${String(natal.lunar.day).padStart(2, "0")}` : null,
        time: time ? `${String(time.h).padStart(2, "0")}:${String(time.m).padStart(2, "0")}` : null,
        hourKnown: !!time,
        calendar,
        gender: gender || null,
      },
      pillars,
      ganji: natal.gz,
      dayMaster: {
        label: `${E.STEMS_H[natal.dayStem]} ${elName(dayKey)} (${polarity}) ${E.STEMS[natal.dayStem]}`,
        element: elName(dayKey),
        polarity,
        note: DAY_MASTER_NOTE[dayKey],
      },
      elements: { counts, share, missing, strongest: elName(strongest), weakest: elName(weakest), total: natal.total },
      strength: {
        label: STRENGTH_EN[strengthKey] || strengthKey,
        korean: strengthKey,
        score: natal.balanceScore,
        note: STRENGTH_NOTE[strengthKey] || "",
      },
      solarTerm: natal.termInfo ? { name: natal.termInfo.month + "/" + natal.termInfo.day, raw: natal.termInfo } : null,
      note: "Computed in this browser from the solar terms at the moment of birth. The hour pillar is left out when the birth time is unknown.",
    };
    return chart;
  }

  /**
   * Show a chart on the page. The page's own button calls this; the agents'
   * website_compute_saju_chart does not, so a question never changes the page.
   */
  showChart(chart) {
    this.state.chart = chart;
    this.state.version += 1;
    renderChart(this.el("chart-out"), chart);
  }

  /* ----- 2. the cards (a pure calculation) ----- */

  /**
   * Draw three Major Arcana and describe them. Pure: it changes nothing on the page.
   * Read by website_draw_tarot_cards.
   *
   * @param {{topic: string}} args
   * @returns {object} the spread, or {ok: false, reason, field}
   */
  drawCards(args) {
    const topicKey = args && args.topic ? String(args.topic) : "today";
    if (!TOPIC_EN[topicKey]) {
      return { ok: false, reason: "Choose a topic: love, reunion, money or today.", field: "topic" };
    }
    const picked = E.drawCards(topicKey);
    const reading = E.tarotReading(topicKey, picked);
    const topic = TOPIC_EN[topicKey];
    const cards = reading.cards.map((c, i) => {
      const gloss = CARD_EN[c.card.n] || ["", ""];
      return {
        position: topic.positions[i],
        name: c.card.en,
        korean: c.card.name,
        roman: c.card.roman,
        reversed: !!c.reversed,
        label: `${c.card.en}${c.reversed ? " (reversed)" : ""}`,
        gloss: c.reversed ? gloss[1] : gloss[0],
        core: c.meaning,
      };
    });
    return {
      ok: true,
      topic: { key: topicKey, title: topic.title, positions: topic.positions },
      cards,
      band: reading.band,
      bandLabel: BAND_EN[reading.band] || reading.band,
      headline: reading.headline,
      advice: { do: reading.doText, avoid: reading.avoidText },
      note: "Shuffled in this browser from the 22 Major Arcana. A reversed card carries its reversed meaning; about a third of the draws are reversed.",
    };
  }

  /**
   * Show a spread on the page. The page's own button calls this.
   */
  showCards(spread) {
    this.state.cards = spread;
    this.state.version += 1;
    renderCards(this.el("cards-out"), spread);
  }

  /* ----- 3. the written reading (a write the visitor can undo) ----- */

  /**
   * Put a written reading on the page and keep it in this browser.
   * Wrapped by website_publish_reading (effect: write) — the visitor can clear it
   * with the page's own button, so it needs no confirmation.
   *
   * @param {object} args headline, body, and what the reading was built from
   * @returns {object} a receipt, or {ok: false, reason, field}
   */
  publishReading(args) {
    const a = args || {};
    const headline = String(a.headline || "").trim();
    const body = String(a.body || "").trim();
    if (!headline) return { ok: false, reason: "Give the reading a headline of one line.", field: "headline" };
    if (headline.length > 140) return { ok: false, reason: "Keep the headline under 140 characters.", field: "headline" };
    if (!body) return { ok: false, reason: "The reading has no text yet. Write the reading, then publish it.", field: "body" };
    if (body.length > MAX_BODY) return { ok: false, reason: `Keep the reading under ${MAX_BODY} characters.`, field: "body" };

    let chart = null;
    if (a.birthDate) {
      chart = this.computeChart({ birthDate: a.birthDate, birthTime: a.birthTime, calendar: a.calendar, gender: a.gender });
      if (!chart.ok) return chart;
    }
    const topicKey = a.topic && TOPIC_EN[a.topic] ? a.topic : "";
    const cardLabels = Array.isArray(a.cards) ? a.cards.filter((x) => typeof x === "string").slice(0, 3) : [];

    const savedAt = new Date().toISOString();
    const reading = {
      id: `r${Date.now().toString(36)}`,
      headline,
      body,
      savedAt,
      chart,
      topic: topicKey || null,
      topicTitle: topicKey ? TOPIC_EN[topicKey].title : null,
      cards: cardLabels,
    };
    this.state.reading = reading;
    this.state.version += 1;
    if (chart) this.showChart(chart);
    renderReading(this.el("reading-out"), reading);
    renderClearButton(true);
    this.store(reading);

    return {
      ok: true,
      id: reading.id,
      savedAt,
      headline,
      chartIncluded: !!chart,
      cardsShown: cardLabels.length,
      keptInThisBrowser: this.history().length,
      note: "The reading is on the page under 'Your written reading' and kept in this browser only. The visitor can clear it with the Clear button.",
    };
  }

  /** Remove the written reading from the page. The Clear button calls this. */
  clearReading() {
    this.state.reading = null;
    this.state.version += 1;
    const out = this.el("reading-out");
    if (out) {
      out.replaceChildren(placeholder("Nothing written yet. Compute your chart and draw your cards, then ask the assistants for a reading."));
    }
    renderClearButton(false);
    return { ok: true };
  }

  /* ----- local history (this browser only) ----- */

  history() {
    try {
      const raw = globalThis.localStorage ? globalThis.localStorage.getItem(STORE_KEY) : null;
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (error) {
      return [];
    }
  }

  store(reading) {
    try {
      if (!globalThis.localStorage) return;
      const list = this.history().filter((r) => r && r.id !== reading.id);
      list.unshift({ id: reading.id, headline: reading.headline, savedAt: reading.savedAt, body: reading.body });
      globalThis.localStorage.setItem(STORE_KEY, JSON.stringify(list.slice(0, 10)));
    } catch (error) {
      // A full or blocked store must not stop the reading from appearing.
      console.warn("Could not keep this reading in the browser", error);
    }
  }

  el(id) {
    return typeof document === "undefined" ? null : document.getElementById(id);
  }
}

/* ---------- rendering ---------- */

function placeholder(text) {
  const p = document.createElement("p");
  p.className = "placeholder";
  p.textContent = text;
  return p;
}

function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  // `text` is usually a string, but a list item takes an inline fragment so that bold
  // and code inside a bullet survive.
  if (typeof text === "string" || typeof text === "number") {
    el.textContent = String(text);
  } else if (text) {
    el.append(text);
  }
  return el;
}

function renderChart(out, chart) {
  if (!out || typeof document === "undefined") return;
  out.replaceChildren();

  const head = node("div", "chart-head");
  const pillars = node("div", "pillars");
  chart.pillars.forEach((p) => {
    const cell = node("div", "pillar" + (p.known ? "" : " unknown"));
    cell.append(
      node("span", "pillar-label", p.position),
      node("span", "pillar-ganji", p.known ? p.ganji : "—"),
      node("span", "pillar-hangul", p.known ? p.hangul : "time unknown"),
      node("span", "pillar-el", p.known ? `${p.stem.element} · ${p.branch.element}` : ""),
    );
    pillars.append(cell);
  });
  head.append(pillars);
  out.append(head);

  const dm = node("div", "chart-line");
  dm.append(node("span", "k", "Day master"), node("span", "v", chart.dayMaster.label));
  out.append(dm);
  out.append(node("p", "chart-note", chart.dayMaster.note));

  const el = node("div", "element-bars");
  el.append(node("span", "k", "Five elements"));
  ELEMENTS.forEach((key) => {
    const name = elName(key);
    const pct = chart.elements.share[name] || 0;
    const row = node("div", "el-row");
    row.append(node("span", "el-name", `${name} ${ELEMENT_HANJA[key]}`));
    const bar = node("span", "el-bar");
    const fill = node("span", "el-fill");
    fill.style.width = `${Math.max(pct, 2)}%`;
    fill.dataset.element = key;
    bar.append(fill);
    row.append(bar, node("span", "el-pct", `${pct}%`));
    el.append(row);
  });
  out.append(el);

  const foot = node("div", "chart-foot");
  foot.append(node("span", "badge", `Strength · ${chart.strength.korean} ${chart.strength.label}`));
  if (chart.elements.missing.length) {
    foot.append(node("span", "badge quiet", `Missing · ${chart.elements.missing.join(", ")}`));
  }
  foot.append(node("span", "badge quiet", `Strongest · ${chart.elements.strongest}`));
  out.append(foot);
  out.append(node("p", "chart-note small", chart.note));
}

function renderCards(out, spread) {
  if (!out || typeof document === "undefined") return;
  out.replaceChildren();
  out.append(node("p", "cards-topic", `${spread.topic.title} · ${spread.bandLabel}`));
  const wrap = node("div", "card-row");
  spread.cards.forEach((c) => {
    const card = node("div", "tarot-card" + (c.reversed ? " reversed" : ""));
    card.append(
      node("span", "card-roman", c.roman),
      node("span", "card-name", c.name),
      node("span", "card-korean", c.korean + (c.reversed ? " · reversed" : "")),
      node("span", "card-position", c.position),
    );
    wrap.append(card);
  });
  out.append(wrap);
  const notes = node("ul", "card-gloss");
  spread.cards.forEach((c) => {
    notes.append(node("li", "", `${c.position}: ${c.gloss}`));
  });
  out.append(notes);
}

function renderReading(out, reading) {
  if (!out || typeof document === "undefined") return;
  out.replaceChildren();
  out.append(node("h4", "reading-headline", reading.headline));

  const meta = node("p", "reading-meta");
  const parts = [];
  if (reading.chart) parts.push(`Chart ${reading.chart.ganji}`);
  if (reading.topicTitle) parts.push(reading.topicTitle);
  if (reading.cards.length) parts.push(reading.cards.join(" · "));
  parts.push(new Date(reading.savedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }));
  meta.textContent = parts.join("  ·  ");
  out.append(meta);

  const body = node("div", "reading-body");
  // A small, safe line reader: "## " headings, "- " bullets, blank lines between
  // paragraphs. Everything else is a paragraph. No HTML from the model is trusted.
  let paragraph = [];
  let list = null;
  const flushParagraph = () => {
    if (!paragraph.length) return;
    const p = node("p", "");
    p.append(inline(paragraph.join(" ")));
    body.append(p);
    paragraph = [];
  };
  const flushList = () => {
    if (list) body.append(list);
    list = null;
  };
  reading.body.split(/\r?\n/).forEach((raw) => {
    const line = raw.trim();
    if (!line) {
      flushParagraph();
      flushList();
      return;
    }
    const heading = /^#{2,4}\s+(.*)$/.exec(line);
    if (heading) {
      flushParagraph();
      flushList();
      body.append(node("h5", "", heading[1]));
      return;
    }
    const bullet = /^([-*•]|\d+\.)\s+(.*)$/.exec(line);
    if (bullet) {
      flushParagraph();
      if (!list) list = node("ul", "");
      list.append(node("li", "", inline(bullet[2])));
      return;
    }
    flushList();
    paragraph.push(line);
  });
  flushParagraph();
  flushList();
  out.append(body);
  out.append(node("p", "reading-disclaimer", "A reading is a mirror for reflection, not a prediction of a fixed future, and not medical, legal or financial advice."));
}

// Bold and inline code only: the model writes short Markdown, and this keeps it safe.
function inline(text) {
  const frag = document.createDocumentFragment();
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m;
  while ((m = pattern.exec(text)) !== null) {
    if (m.index > last) frag.append(document.createTextNode(text.slice(last, m.index)));
    const token = m[0];
    if (token.startsWith("**")) frag.append(node("strong", "", token.slice(2, -2)));
    else frag.append(node("code", "", token.slice(1, -1)));
    last = m.index + token.length;
  }
  if (last < text.length) frag.append(document.createTextNode(text.slice(last)));
  return frag;
}

function renderClearButton(show) {
  if (typeof document === "undefined") return;
  const button = document.getElementById("clear-reading");
  if (button) button.hidden = !show;
}

/* ---------- wiring ---------- */

export const App = { page: new WolhaPage() };

function wire() {
  const chartForm = document.getElementById("chart-form");
  if (chartForm) {
    chartForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const error = document.getElementById("chart-error");
      const args = {
        birthDate: document.getElementById("birth-date").value,
        birthTime: document.getElementById("birth-time").value,
        calendar: document.getElementById("calendar").value,
        gender: document.getElementById("gender").value,
      };
      const chart = App.page.computeChart(args);
      if (!chart.ok) {
        if (error) error.textContent = chart.reason;
        return;
      }
      if (error) error.textContent = "";
      App.page.showChart(chart);
    });
  }

  const tarotForm = document.getElementById("tarot-form");
  if (tarotForm) {
    tarotForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const spread = App.page.drawCards({ topic: document.getElementById("topic").value });
      if (!spread.ok) return;
      App.page.showCards(spread);
    });
  }

  const clear = document.getElementById("clear-reading");
  if (clear) clear.addEventListener("click", () => App.page.clearReading());
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
  else wire();
}
