// On a phone held sideways the felt has a set height: each side's melds are drawn as
// large as they fit in it, up to the size of the piles' cards, and smaller as they grow
// in number. Elsewhere the page scrolls and the sizes are the style sheet's.
const smallest = 1;
const steps = [.46, .38, .3];

export function fitMelds(board) {
  const fit = () => {
    if (!board.isConnected) return;
    if (!board.closest(".landscape-match")) {
      for (const zone of board.querySelectorAll(".rummy-zone")) zone.removeAttribute("style");
      return;
    }
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const sides = [...board.querySelectorAll(".rummy-side")].map(side => ({ side, zones: [...side.querySelectorAll(".rummy-zone")] }));
    const size = (zones, card, step) => {
      for (const zone of zones) {
        zone.style.setProperty("--french-meld-card", `${card}rem`);
        zone.style.setProperty("--meld-step", step);
      }
    };
    // The room is the felt's own, whatever the melds now ask for.
    for (const { zones } of sides) size(zones, .1, steps[0]);
    const style = getComputedStyle(board);
    const inside = board.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const largest = (board.querySelector(".rummy-pile")?.offsetWidth ?? 3 * rem) / rem;
    for (const { side, zones } of sides) {
      if (!side.querySelector(".french-meld")) { size(zones, 1.5, steps[0]); continue; }
      const margins = getComputedStyle(side);
      const room = inside - parseFloat(margins.marginTop) - parseFloat(margins.marginBottom);
      // Every card of a run keeps its corner in sight.
      const fits = (card, step) => {
        size(zones, card, step);
        return side.offsetHeight <= room + .5 && [...side.querySelectorAll(".french-meld-card")]
          .every(slot => slot.offsetWidth >= card * rem * (step - .06));
      };
      let best = { card: smallest, step: steps.at(-1) };
      for (const step of steps) {
        let low = smallest, high = largest;
        if (fits(high, step)) low = high;
        while (high - low > .05) {
          const middle = (low + high) / 2;
          if (fits(middle, step)) low = middle; else high = middle;
        }
        // Closer cards only where they make them clearly larger.
        if (low > best.card * (best.step === step ? 1 : 1.12) || best.card === smallest) best = { card: low, step };
      }
      size(zones, best.card, best.step);
    }
  };
  requestAnimationFrame(fit);
  let last = "";
  new ResizeObserver(([entry], observer) => {
    if (!board.isConnected) { observer.disconnect(); return; }
    const now = `${Math.round(entry.contentRect.width)}/${window.innerHeight}`;
    if (last && now !== last) fit();
    last = now;
  }).observe(board);
}
