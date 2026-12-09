// Registers the reading room's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Every action wraps a method on the page object in app.js, so the page's own buttons
// and the agents follow one set of rules. Nothing here calculates a chart or a card.
import { App } from "./app.js";

class SiteActions {
  /**
   * Register the room's actions with the runtime.
   *
   * @param {{register: Function}} actions The runtime registry facade.
   */
  static registerActions(actions) {
    actions.register(SiteActions.siteStateAction());
    actions.register(SiteActions.chartAction());
    actions.register(SiteActions.cardsAction());
    actions.register(SiteActions.publishAction());
  }

  /** The page's current holdings: what has been computed, drawn and written. */
  static siteStateAction() {
    return {
      name: "get_site_state",
      description:
        "Read this page: today's date, whether a chart and a spread are already on the page, the chart's pillars and elements, the drawn cards, the last written reading, the four tarot topics with their three positions, and the limits. Call it at the start of a reading and again in any turn that needs the page, because the visitor can also use the page's own buttons. It returns no result from an earlier turn.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: SiteActions.siteState,
    };
  }

  static siteState() {
    return App.page.getState();
  }

  /**
   * The site's own Four Pillars calculation. Pure: it does not change the page.
   */
  static chartAction() {
    return {
      name: "compute_saju_chart",
      description:
        "Compute the visitor's Korean Four Pillars (Saju) chart from a birth date, and optionally a birth time. Returns the four pillars with hanja and readings, the day master and its element, the five-element counts and shares, the missing and strongest elements, the support strength, and the solar term. The calculation is the page's solar-term astronomy, so it depends on the exact date: call it with the visitor's own details rather than reusing a chart from an earlier turn. Refuses a date outside 1900-2027 or a time that is not HH:MM, with ok false and a reason. It does not put the chart on the page; the reading is what shows it.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["birthDate"],
        properties: {
          birthDate: {
            type: "string",
            description: "The birth date the visitor gave, as YYYY-MM-DD. Between 1900-01-01 and 2027-12-31.",
          },
          birthTime: {
            type: "string",
            description: "The birth time the visitor gave, as HH:MM in 24-hour time. Leave it out when they do not know it: then the hour pillar is left out and the chart has six characters.",
          },
          calendar: {
            type: "string",
            enum: ["solar", "lunar"],
            description: "Which calendar the date is in. Default solar. Use lunar only when the visitor says the date is a lunar one.",
          },
          gender: {
            type: "string",
            enum: ["female", "male", ""],
            description: "What the visitor says they are, if they say. Optional; an empty string when they prefer not to say.",
          },
        },
      },
      execute: SiteActions.chart,
    };
  }

  static chart(args) {
    return App.page.computeChart(args);
  }

  /**
   * The site's own deck. Pure: it does not change the page.
   */
  static cardsAction() {
    return {
      name: "draw_tarot_cards",
      description:
        "Draw and describe a three-card tarot spread from this page's 22 Major Arcana, for one topic: love, reunion, money or today. Each draw is a fresh shuffle, so two calls give different cards. Returns three cards in the topic's three positions, each with its English and Korean name, roman numeral, upright or reversed, a one-line reading, the deck's Korean core meaning, and the spread's band, headline and one do and one avoid. Use the cards it returns; never invent a card.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["topic"],
        properties: {
          topic: {
            type: "string",
            enum: ["love", "reunion", "money", "today"],
            description: "What the visitor is asking about. Pick the closest of the four; there is no general spread.",
          },
        },
      },
      execute: SiteActions.cards,
    };
  }

  static cards(args) {
    return App.page.drawCards(args);
  }

  /**
   * Puts the written reading on the page. Runs without a dialog because the visitor can
   * clear it on the page; it never sends, books or pays for anything.
   */
  static publishAction() {
    return {
      name: "publish_reading",
      description:
        "Put a written reading on this page, under 'Your written reading', and keep a copy in the visitor's browser. Call it once at the end of a reading, after website_compute_saju_chart and/or website_draw_tarot_cards, passing their exact values: birthDate, birthTime, calendar and gender so the chart is shown again on the page, and the cards' labels (for example 'The Tower (reversed)') so the spread is named. Write the body as short Markdown: paragraphs, '## ' headings, and '- ' bullets, under 6000 characters. Returns a receipt with the reading's id and time, or ok false with a reason. It does not send the reading to anyone, book anything or take payment, and the visitor can clear it with the page's own button.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["headline", "body"],
        properties: {
          headline: {
            type: "string",
            minLength: 1,
            maxLength: 140,
            description: "One line that names the reading, in the visitor's language. Shown as its title on the page.",
          },
          body: {
            type: "string",
            minLength: 1,
            maxLength: 6000,
            description: "The reading itself, as short Markdown: paragraphs, '## ' headings, '- ' bullets. This is the only text the page stores.",
          },
          birthDate: {
            type: "string",
            description: "The birth date used for the chart, as YYYY-MM-DD. Leave it out only when the reading has no chart.",
          },
          birthTime: {
            type: "string",
            description: "The birth time used for the chart, as HH:MM. Leave it out when the visitor did not give one.",
          },
          calendar: {
            type: "string",
            enum: ["solar", "lunar"],
            description: "The calendar of that birth date. Solar unless the visitor said lunar.",
          },
          gender: {
            type: "string",
            enum: ["female", "male", ""],
            description: "What the visitor said they are, or an empty string.",
          },
          topic: {
            type: "string",
            enum: ["love", "reunion", "money", "today"],
            description: "The topic of the spread, when there is one.",
          },
          cards: {
            type: "array",
            maxItems: 3,
            items: { type: "string" },
            description: "The three card labels exactly as website_draw_tarot_cards returned them, for example 'The Star' or 'The Tower (reversed)'.",
          },
        },
      },
      execute: SiteActions.publish,
    };
  }

  static publish(args) {
    return App.page.publishReading(args);
  }
}

export const registerActions = SiteActions.registerActions;
