import { onLanguageChange, t } from "./i18n.js";
import { configuredEndpoint, customEndpoint, endpointHost, setEndpoint, validEndpoint } from "./session.js";

// The settings in the masthead (theme, language and IRC server): laid out in the bar on wide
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

// The IRC server, shown and changed from the settings: a button with its address
// that opens a small dialog. Saving reloads the page on the new server.
const panel = settings.querySelector(".settings-panel");
const serverButton = document.createElement("button");
serverButton.type = "button";
serverButton.className = "server-button";
const dialog = document.createElement("dialog");
dialog.className = "server-dialog";
dialog.innerHTML = `<form method="dialog">
  <h2 id="server-title"></h2>
  <p class="server-current"></p>
  <label for="server-url" class="server-url-label"></label>
  <input id="server-url" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="wss://…">
  <p class="server-hint muted"></p>
  <div class="actions">
    <button type="submit" class="primary" value="save"></button>
    <button type="button" class="server-reset"></button>
    <button type="submit" value="cancel" formnovalidate></button>
  </div>
</form>`;
dialog.setAttribute("aria-labelledby", "server-title");
panel.append(serverButton);
document.body.append(dialog);
const field = dialog.querySelector("#server-url");
const [save, reset, cancel] = dialog.querySelectorAll("button");

function label() {
  const host = endpointHost(configuredEndpoint);
  serverButton.textContent = t("server.button", { host });
  serverButton.title = t("server.title");
  serverButton.setAttribute("aria-label", `${t("server.title")}: ${host}${customEndpoint ? "" : ` (${t("server.default")})`}`);
  dialog.querySelector("h2").textContent = t("server.title");
  dialog.querySelector(".server-current").textContent = t("server.current", {
    host: customEndpoint ? host : `${host} (${t("server.default")})`,
  });
  dialog.querySelector("label").textContent = t("server.address");
  dialog.querySelector(".server-hint").textContent = t("server.hint");
  save.textContent = t("server.save");
  reset.textContent = t("server.reset");
  reset.hidden = !customEndpoint;
  cancel.textContent = t("server.cancel");
}
label();
onLanguageChange(label);

serverButton.onclick = () => {
  field.value = customEndpoint ? configuredEndpoint : "";
  field.setCustomValidity("");
  if (!wide.matches) settings.open = false;
  dialog.showModal();
};
field.oninput = () => field.setCustomValidity("");
reset.onclick = () => {
  setEndpoint(null);
  location.reload();
};
dialog.addEventListener("close", () => {
  if (dialog.returnValue !== "save") return;
  const value = field.value.trim();
  if (!value || value === configuredEndpoint) return;
  setEndpoint(value);
  location.reload();
});
save.addEventListener("click", event => {
  const value = field.value.trim();
  if (value && !validEndpoint(value)) {
    event.preventDefault();
    field.setCustomValidity(t("server.invalid"));
    field.reportValidity();
  }
});
