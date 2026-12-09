// The actions this site shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this site, the bridge loads it in a hidden frame on this site's origin, which has
// no page.
//
// This room shares its two calculators, so any other agentic website can compute a real
// Four Pillars chart or draw a real spread instead of describing one. Both are pure: they
// take the caller's own input and return the same answer this page would show for it.
// Nothing about this site's visitor is involved.
import { App } from "../app.js";

class BridgeActions {
  /** Every site on the web: both reads return only what the public page shows for the input. */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared reads.
   *
   * @param {{register: Function}} actions The runtime registry facade.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.chartAction());
    actions.register(BridgeActions.cardsAction());
  }

  /** The Four Pillars calculation, for other agent sites. */
  static chartAction() {
    return {
      name: "compute_saju_chart",
      description:
        "Compute a Korean Four Pillars (Saju) chart from a birth date and optional birth time, with this site's own solar-term astronomy. Returns the four pillars with hanja and readings, the day master, the five-element counts and shares, the strength and the solar term. Changes nothing and holds no visitor data. Call it before describing anyone's chart.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["birthDate"],
        properties: {
          birthDate: { type: "string", description: "The birth date as YYYY-MM-DD, between 1900-01-01 and 2027-12-31." },
          birthTime: { type: "string", description: "The birth time as HH:MM, optional. Without it the hour pillar is left out." },
          calendar: { type: "string", enum: ["solar", "lunar"], description: "The calendar of that date. Default solar." },
          gender: { type: "string", enum: ["female", "male", ""], description: "Optional; an empty string when unknown." },
        },
      },
      execute: (args) => App.page.computeChart(args),
    };
  }

  /** The three-card draw, for other agent sites. */
  static cardsAction() {
    return {
      name: "draw_tarot_cards",
      description:
        "Draw and describe a three-card spread from this site's 22 Major Arcana for one topic: love, reunion, money or today. Returns each card's position, name, orientation and one-line reading, and the spread's band and advice. Changes nothing and holds no visitor data.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["topic"],
        properties: {
          topic: { type: "string", enum: ["love", "reunion", "money", "today"], description: "What the question is about." },
        },
      },
      execute: (args) => App.page.drawCards(args),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
