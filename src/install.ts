/**
 * The event Chrome, Edge and Android browsers send when the app can be
 * installed. Keeping it lets the Install button open the browser's own
 * install window later. TypeScript's DOM types do not have it yet.
 */
export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

/**
 * Which steps the Install button explains when the browser gave no install
 * event: iPhones and iPads never do, and are installed from Safari's Share
 * menu; other browsers (Firefox, Safari on a Mac) have their own menus.
 * iPads ask for the desktop site, so they say "Macintosh" but have a touch
 * screen, which no Mac has.
 */
export function installStepsFor(
  userAgent: string,
  maxTouchPoints: number,
): "installStepsIos" | "installStepsOther" {
  const isIos =
    /iPhone|iPad|iPod/.test(userAgent) ||
    (userAgent.includes("Macintosh") && maxTouchPoints > 1);
  return isIos ? "installStepsIos" : "installStepsOther";
}
