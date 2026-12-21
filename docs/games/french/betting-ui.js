// The poker betting bar: the pot and the own chips (poker/piece.js's chips), and the
// moves the rules allow now (betting.js's legalActions): fold, check or call, bet or
// raise with an amount (a slider and a stepper, kept within the allowed range) and
// all-in. element is js/ui/controls.js's element(tag, text, classes).
import { pokerChip } from "../poker/piece.js";
import { t } from "../../js/i18n.js";
import { chipBreakdown, clampBet } from "./betting.js";

// A pile of chips for an amount, at most `most` chips drawn, and its number.
export function chipPile(amount, label, element, most = 6) {
  const pile = element("div", "", "poker-pile");
  const chips = element("span", "", "poker-pile-chips");
  chips.setAttribute("aria-hidden", "true");
  let drawn = 0;
  for (const { value, count } of chipBreakdown(amount)) {
    for (let index = 0; index < count && drawn < most; index++, drawn++) chips.append(pokerChip(value));
  }
  pile.append(chips, element("span", label, "poker-pile-label muted"), element("strong", String(amount), "poker-pile-amount"));
  return pile;
}

// legal: legalActions(state, seat); stack: the own chips behind; pot: all chips in the
// pot; step: the smallest change of a bet (the small blind, say); amount: the bet to
// start from (else the least allowed); onAction({ type, amount }) as betting.js's act
// takes it; onAmount(amount) as the amount changes, to keep it across redraws.
export function bettingBar({ legal, stack, pot, step = 1, amount, onAction, onAmount, disabled = false }, element) {
  const bar = element("section", "", "poker-bar");
  bar.setAttribute("aria-label", t("poker.betting"));
  const piles = element("div", "", "poker-bar-piles");
  piles.append(chipPile(pot, t("poker.pot"), element), chipPile(stack, t("poker.stack"), element));
  bar.append(piles);

  const actions = element("div", "", "poker-bar-actions");
  const action = (label, type, value, classes = "") => {
    const control = element("button", label, `poker-action poker-${type}${classes}`);
    control.type = "button";
    control.disabled = disabled;
    control.onclick = () => onAction?.(value === undefined ? { type } : { type, amount: value() });
    return control;
  };
  if (legal.fold) actions.append(action(t("poker.fold"), "fold"));
  if (legal.check) actions.append(action(t("poker.check"), "check"));
  else if (legal.call) actions.append(action(t("poker.call", { amount: legal.call }), "call"));

  const kind = legal.bet ? "bet" : legal.raise ? "raise" : null;
  const range = kind && legal[kind];
  if (range && range.max > range.min) {
    let value = clampBet(amount ?? range.min, range, step);
    const sizing = element("div", "", "poker-sizing");
    const slider = element("input", "", "poker-slider");
    Object.assign(slider, { type: "range", min: range.min, max: range.max, step, value, disabled });
    slider.setAttribute("aria-label", t("poker.amount"));
    const field = element("input", "", "poker-amount");
    Object.assign(field, { type: "number", min: range.min, max: range.max, step, value, disabled, inputMode: "numeric" });
    field.setAttribute("aria-label", t("poker.amount"));
    const go = action("", kind, () => value, " primary");
    const show = next => {
      value = clampBet(next, range, step);
      slider.value = field.value = value;
      go.textContent = t(`poker.${kind}`, { amount: value });
      onAmount?.(value);
    };
    const stepper = (label, sign, text) => {
      const control = element("button", text, "poker-step");
      control.type = "button";
      control.disabled = disabled;
      control.setAttribute("aria-label", label);
      control.onclick = () => show(value + sign * step);
      return control;
    };
    slider.oninput = () => show(Number(slider.value));
    field.onchange = () => show(Number(field.value));
    sizing.append(stepper(t("poker.less"), -1, "−"), slider, field, stepper(t("poker.more"), 1, "+"));
    show(value);
    actions.append(go);
    bar.append(sizing);
  } else if (range) {
    // Only one amount: the bet or raise is all the chips.
    actions.append(action(t(`poker.${kind}`, { amount: range.min }), kind, () => range.min, " primary"));
  }
  // All-in, unless a call or the one bet allowed already is.
  if (legal.allIn && legal.call < stack && !(range && range.min === range.max)) {
    actions.append(action(t("poker.allIn", { amount: stack }), "allIn"));
  }
  bar.append(actions);
  return bar;
}
