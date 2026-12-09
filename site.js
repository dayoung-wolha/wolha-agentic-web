// Mounts the reading room's assistant inside the page. Load it with:
//   <script type="module" src="site.js"></script>
// The page needs the mount markup (#assistant, #assistant-status, #agent-app).
//
// The room has no irreversible action: computing a chart and drawing cards change
// nothing, and a published reading can be cleared on the page. So DIALOGS is empty and
// no confirmation dialog is offered. The consent card for any partner site the runtime
// may show is still handled here.

/**
 * Boots the browser runtime in the page's assistant section.
 */
export class AssistantMount {
  /** The first chat message once the visitor has a key: what the room can do. */
  static GREETING =
    "I'm Wolha. Give me a birth date (and the time, if you know it) and I'll compute your Four Pillars, draw three tarot cards, and read them together. You can also ask for the cards alone.";

  /** The confirmation dialog's words for each irreversible action. The room has none. */
  static DIALOGS = {};

  /**
   * Boot the runtime and report the result in the status line.
   *
   * @returns {Promise<object|null>} The runtime engine, or null when boot failed.
   */
  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      const needsKey = AssistantMount.needsKey(booted.engine);
      status.textContent = needsKey
        ? "The room needs your AI provider key. Add it in AI model settings below — the page's own chart and cards work without it."
        : "The assistants are connected to this page.";
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      // The page must keep working without the assistant.
      status.textContent = "The assistant could not load. You can still compute your chart and draw cards above.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * Tell whether the chat needs the visitor's key before it can answer.
   *
   * @param {object} engine The runtime's engine.
   * @returns {boolean} True when the site uses a real model, does not pay for it, and has no key.
   */
  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  /** Replace the runtime's general first chat message with GREETING. */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  /**
   * Confirm actions before they run. No action of this page is irreversible, so every
   * call goes to the runtime's own dialog (used only by a partner site's action).
   *
   * @param {Array<object>} items Actions waiting for confirmation.
   * @returns {Promise<boolean>} True when the visitor confirms.
   */
  static async review(items) {
    const confirmed = await AssistantMount.defaultReview(items);
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Ask the visitor, with the runtime's consent card, whether to contact a partner site.
   *
   * @param {object} info What the card shows.
   * @returns {Promise<string>} The card's answer: "allow", "always" or "decline".
   */
  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /** Name the newest consent card after its title, for screen readers. */
  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    title.tabIndex = -1;
    title.focus();
  }

  /** Put focus back in the chat input when a dialog left it on the page body. */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

// Boot only in a browser.
if (typeof window !== "undefined") {
  await AssistantMount.start();
}
