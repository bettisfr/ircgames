// The settings in the masthead (theme and language): laid out in the bar on wide
// screens, folded behind one button on narrow ones.
const settings = document.querySelector("#settings");
const toggle = settings.querySelector("summary");
const wide = matchMedia("(min-width: 48rem)");

function fit() {
  settings.classList.toggle("settings-inline", wide.matches);
  settings.open = wide.matches;
}

wide.addEventListener("change", fit);
fit();

document.addEventListener("click", event => {
  if (!wide.matches && settings.open && !settings.contains(event.target)) settings.open = false;
});
settings.addEventListener("keydown", event => {
  if (event.key !== "Escape" || wide.matches || !settings.open) return;
  settings.open = false;
  toggle.focus();
});
