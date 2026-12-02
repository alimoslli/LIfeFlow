"use strict";

/**
 * The one permission LifeFlow for Mac gives a window: the microphone, for live voice (ADR 0036). Everything else (camera,
 * location, notifications, clipboard, screen capture, every other page) stays refused, as the security review asked.
 *
 * The microphone is allowed only when ALL of these hold:
 *  - the person just tapped the mic (or chose "Talk to ..." in the menu bar): `arm()` was called within `windowMs`;
 *  - it is audio only (never video), asked once per tap (`taken`);
 *  - the page asking is the skyling's own window at the pinned LifeFlow origin.
 * Pure (a clock goes in), so it is tested without a screen or a microphone.
 */
function createMicGate({ origin, now = Date.now, windowMs = 15_000 }) {
  let armedAt = 0;
  let taken = false;
  const fresh = () => armedAt > 0 && now() - armedAt <= windowMs;
  const pathOf = (raw) => {
    try {
      const u = new URL(raw);
      return u.origin === origin ? u.pathname : null;
    } catch {
      return null;
    }
  };
  return {
    /** The person tapped the mic. */
    arm() {
      armedAt = now();
      taken = false;
    },
    /** A call hung up: its grant ends with it. A grant that was armed for a NEWER call and not used yet is left alone (a quick second look). */
    release() {
      if (taken || !fresh()) armedAt = 0;
    },
    disarm() {
      armedAt = 0;
    },
    isArmed: fresh,
    /** Decides a permission request from the page (Electron's request handler). */
    request(permission, details, pageUrl) {
      if (permission !== "media" || !fresh() || taken) return false;
      const types = details?.mediaTypes;
      if (!Array.isArray(types) || types.length !== 1 || types[0] !== "audio") return false;
      if (pathOf(details?.requestingUrl ?? "") !== "/desktop/skyling" || pathOf(pageUrl ?? "") !== "/desktop/skyling") return false;
      taken = true;
      return true;
    },
    /** Decides a permission check (Electron's check handler: device labels and the like). */
    check(permission, requestingOrigin, details, pageUrl) {
      if (permission !== "media" || !fresh()) return false;
      if (requestingOrigin !== origin) return false;
      // like a request: only the skyling's own page, so the wheel and the timeline can't even list audio devices after a tap
      if (pathOf(pageUrl ?? "") !== "/desktop/skyling") return false;
      return details?.mediaType === "audio";
    },
  };
}

module.exports = { createMicGate };
