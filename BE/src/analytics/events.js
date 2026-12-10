// Analytics events. The frontend calls track() at five moments; nothing is sent
// until an analytics tool is connected with setAnalyticsSender().
//
// Privacy rule: only the event names and prop values listed below can ever leave
// the app. Any other prop (a grade, a CGPA, a course name) is dropped here.

/** Allowed events and, for each prop, the only values it may take. */
export const EVENTS = Object.freeze({
  setup_completed: { scale: ['5.0', '4.0', 'custom'] },
  history_saved: { mode: ['quick', 'full'] },
  plan_created: {},
  target_solved: { status: ['secured', 'unreachable', 'needed'] },
  exam_calculated: {},
});

let sender = null;

/** Connect the analytics tool. Pass null to disconnect. */
export function setAnalyticsSender(fn) {
  sender = typeof fn === 'function' ? fn : null;
}

/** Keep only allowed props with allowed values. */
export function cleanProps(name, props) {
  const allowed = EVENTS[name] ?? {};
  const clean = {};
  if (props && typeof props === 'object') {
    for (const [key, values] of Object.entries(allowed)) {
      if (values.includes(props[key])) clean[key] = props[key];
    }
  }
  return clean;
}

/**
 * Send one event. Unknown events are ignored. Never throws.
 * @returns {boolean} true if handed to the sender
 */
export function track(name, props) {
  if (!Object.hasOwn(EVENTS, name) || !sender) return false;
  try {
    sender(name, cleanProps(name, props));
    return true;
  } catch {
    return false;
  }
}

/**
 * Ready-made sender for Umami. Use: setAnalyticsSender(umamiSender).
 * Does nothing if the Umami script is blocked or not loaded yet.
 */
export function umamiSender(name, props) {
  const umami = globalThis.umami;
  if (!umami || typeof umami.track !== 'function') return;
  if (Object.keys(props).length) umami.track(name, props);
  else umami.track(name);
}
