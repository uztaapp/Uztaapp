import { t } from "../lib/language";

export function localizeMapControls(container: HTMLElement | null) {
  for (const [control, label] of [
    ["in", "Acercar mapa"],
    ["out", "Alejar mapa"],
  ] as const) {
    const button = container?.querySelector(`.leaflet-control-zoom-${control}`);
    button?.setAttribute("title", t(label));
    button?.setAttribute("aria-label", t(label));
  }
}
