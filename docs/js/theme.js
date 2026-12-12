import { onLanguageChange, t } from "./i18n.js";
import { labelWithIcon } from "./ui/controls.js";

{
  const toggle = document.querySelector("#theme-toggle");
  const apply = theme => {
    document.documentElement.dataset.theme = theme;
    labelWithIcon(toggle, t(theme === "light" ? "theme.dark" : "theme.light"), theme === "light" ? "moon" : "sun");
  };
  apply(localStorage.getItem("ircgames-theme") === "light" ? "light" : "dark");
  toggle.onclick = () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    localStorage.setItem("ircgames-theme", next);
    apply(next);
  };
  addEventListener("storage", event => {
    if (event.key === "ircgames-theme") apply(event.newValue === "light" ? "light" : "dark");
  });
  onLanguageChange(() => apply(document.documentElement.dataset.theme));
}
