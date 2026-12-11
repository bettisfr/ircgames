// The EN / IT switch in the masthead, and the static text of the page.
import { language, onLanguageChange, setLanguage, translatePage } from "./i18n.js?v=i18n-cache";

const buttons = document.querySelectorAll("[data-language]");

function show() {
  translatePage();
  for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.language === language()));
}

for (const button of buttons) button.onclick = () => setLanguage(button.dataset.language);
onLanguageChange(show);
show();
