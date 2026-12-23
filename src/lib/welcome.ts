export const WELCOME_KEY = "uzta.welcome.v1";
export const WELCOME_EVENT = "uzta:open-welcome";

export function hasSeenWelcome() {
  try {
    if (localStorage.getItem(WELCOME_KEY) === "seen") return true;
  } catch {
    /* Storage is optional. */
  }
  try {
    return sessionStorage.getItem(WELCOME_KEY) === "seen";
  } catch {
    return false;
  }
}

export function rememberWelcome() {
  try {
    localStorage.setItem(WELCOME_KEY, "seen");
  } catch {
    try {
      sessionStorage.setItem(WELCOME_KEY, "seen");
    } catch {
      /* Optional. */
    }
  }
}

export function openWelcomeGuide() {
  window.dispatchEvent(new Event(WELCOME_EVENT));
}
