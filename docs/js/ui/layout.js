// Keep this threshold aligned with the two width queries used by the stylesheets.
export const desktopViewport = matchMedia("(min-width: 70rem)");
// A phone held sideways: a match then has its own layout (assets/landscape.css).
export const landscapePhone = matchMedia("(orientation: landscape) and (max-height: 32rem) and (min-width: 35rem) and (max-width: 69.99rem)");
