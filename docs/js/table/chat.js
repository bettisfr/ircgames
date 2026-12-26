import { element, labelWithIcon } from "../ui/controls.js";
import { t } from "../i18n.js";
import { desktopViewport as wide } from "../ui/layout.js";

const chatClock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

const storageKey = "ircgames-chat";
const peekMs = 4000;
const logKey = "ircgames-chat-log";
const logLimit = 50;
// What tells a keyboard from the browser's own bars, in pixels.
const keyboardMin = 100;
const lowScreen = 200;
const tapMs = 700;

// The table's messages, kept for this tab so a reload does not lose them.
function readLog() {
  try {
    const log = JSON.parse(sessionStorage.getItem(logKey) || "null");
    return log && typeof log.room === "string" && Array.isArray(log.messages) ? log : null;
  } catch {
    return null;
  }
}
function writeLog(log) {
  try {
    sessionStorage.setItem(logKey, JSON.stringify(log));
  } catch {
    // Without storage the messages last until the next reload.
  }
}

// On wide screens, and in a match on a phone held sideways, the chat is a column beside
// the game, which the player can fold
// (the choice is remembered). On narrow screens it slides up over the game from a
// floating button, and starts closed.
function startsCollapsed() {
  try {
    return localStorage.getItem(storageKey) === "collapsed";
  } catch {
    return false; // Storage can be refused.
  }
}

export function tableChat(nick, peers, send) {
  const panel = document.querySelector("#chat");
  const messages = document.querySelector("#messages");
  const form = document.querySelector("#chat-form");
  const input = document.querySelector("#chat-message");
  const submit = form.querySelector("button");
  const toggle = document.querySelector("#chat-toggle");
  const toggleLabel = toggle.querySelector(".chat-toggle-label");
  const badge = toggle.querySelector(".chat-unread");
  const fab = document.querySelector("#chat-fab");
  const fabBadge = fab.querySelector(".chat-unread");
  const peek = document.querySelector("#chat-peek");
  let collapsed = startsCollapsed();
  let sheetOpen = false;
  let available = false;
  let unread = 0;
  let peekTimer;
  let log = { room: "", messages: [] };
  const beside = () => wide.matches || Boolean(panel.closest(".landscape-match"));
  const folded = () => beside() ? collapsed : !sheetOpen;

  function show() {
    const narrow = !beside();
    panel.classList.toggle("chat-float", narrow);
    panel.classList.toggle("chat-collapsed", !narrow && collapsed);
    panel.classList.toggle("chat-sheet-open", narrow && sheetOpen);
    toggle.setAttribute("aria-expanded", String(!folded()));
    toggleLabel.textContent = narrow ? t("chat.close") : t(collapsed ? "chat.show" : "chat.hide");
    const count = folded() ? unread : 0;
    for (const node of [badge, fabBadge]) {
      node.hidden = !count;
      node.textContent = String(count);
      node.title = t("chat.unread", { count });
    }
    const action = narrow ? t("chat.close") : `${toggleLabel.textContent}: ${t("chat.title")}`;
    toggle.setAttribute("aria-label", !narrow && count ? `${action}, ${t("chat.unread", { count })}` : action);
    fab.hidden = !available || !narrow || sheetOpen;
    fab.setAttribute("aria-expanded", String(sheetOpen));
    fab.setAttribute("aria-label", count ? `${t("chat.open")}, ${t("chat.unread", { count })}` : t("chat.open"));
    if (!fab.hidden && !fab.querySelector("svg")) labelWithIcon(fab.querySelector(".chat-fab-icon"), "", "chat");
    if (fab.hidden || !folded()) peek.hidden = true;
  }

  function opened() {
    unread = 0;
    peek.hidden = true;
    show();
    messages.scrollTop = messages.scrollHeight;
    // On a phone, focusing the field would open the keyboard over the messages.
    if (wide.matches) input.focus({ preventScroll: true });
    else panel.querySelector("#chat-toggle").focus({ preventScroll: true });
  }

  function setSheet(open) {
    sheetOpen = open;
    if (open) opened();
    else {
      show();
      fab.focus({ preventScroll: true });
    }
  }

  toggle.onclick = () => {
    if (!beside()) return setSheet(false);
    collapsed = !collapsed;
    try {
      localStorage.setItem(storageKey, collapsed ? "collapsed" : "open");
    } catch {
      // The choice then lasts for this page.
    }
    if (collapsed) show();
    else opened();
  };
  fab.onclick = () => setSheet(true);
  peek.onclick = () => setSheet(true);
  addEventListener("keydown", event => {
    if (event.key === "Escape" && sheetOpen && !beside()) setSheet(false);
  });
  // A click elsewhere leaves it open: the player closes it.
  wide.addEventListener("change", show);

  // A phone's keyboard covers the page without resizing it, and in full screen the browser
  // may not even scroll to the field. While it is up, the chat moves to the part of the
  // screen still visible, so the player sees what they write and the answers.
  const visible = window.visualViewport;
  function besideKeyboard() {
    const open = !wide.matches && !folded() && form.contains(document.activeElement) && visible.scale < 1.1
      && (innerHeight - visible.height > keyboardMin || visible.height < lowScreen);
    const moved = open !== panel.classList.contains("chat-typing");
    panel.classList.toggle("chat-typing", open);
    if (!open) return;
    panel.style.setProperty("--visible-bottom", `${visible.offsetTop + visible.height}px`);
    panel.style.setProperty("--visible-height", `${visible.height}px`);
    if (moved) messages.scrollTop = messages.scrollHeight;
  }
  if (visible) {
    for (const event of ["resize", "scroll"]) visible.addEventListener(event, besideKeyboard);
    for (const event of ["focusin", "focusout"]) form.addEventListener(event, () => setTimeout(besideKeyboard));
  }
  // Touching the button leaves the field focused, so the keyboard stays up between messages.
  submit.onmousedown = event => event.preventDefault();
  // In full screen Android hides its bar at the first touch, and the page moves under the
  // finger: the click then lands beside what was touched. What the finger came down on counts.
  let touched = null;
  document.addEventListener("pointerdown", event => {
    const control = [input, submit].find(node => node.contains(event.target));
    touched = control && event.pointerType === "touch" ? { control, at: performance.now() } : null;
  }, true);
  document.addEventListener("click", event => {
    const { control, at } = touched ?? {};
    touched = null;
    if (!control || control.contains(event.target) || performance.now() - at > tapMs || control.disabled) return;
    event.preventDefault();
    event.stopPropagation();
    if (control === submit) return form.requestSubmit();
    // A field that kept the focus would not call the keyboard back.
    input.blur();
    input.focus({ preventScroll: true });
  }, true);

  // A glimpse of a message that arrives while the chat is folded on a phone.
  function glimpse(sender, text) {
    if (beside() || fab.hidden) return;
    peek.replaceChildren(element("strong", sender), " ", element("span", text));
    peek.hidden = false;
    clearTimeout(peekTimer);
    peekTimer = setTimeout(() => { peek.hidden = true; }, peekMs);
  }

  const relabel = () => {
    // Only the icon, so the message box keeps the room; the name stays for screen
    // readers and as a tooltip.
    labelWithIcon(submit, "", "send");
    submit.setAttribute("aria-label", t("chat.send"));
    submit.title = t("chat.send");
    show();
  };
  relabel();

  function add(sender, text) {
    const now = new Date();
    render(sender, text, now);
    log.messages = [...log.messages, { sender, text, time: now.toISOString() }].slice(-logLimit);
    if (log.room) writeLog(log);
    if (folded() && sender !== nick) {
      unread++;
      show();
      glimpse(sender, text);
    }
  }

  function render(sender, text, now) {
    const message = element("li");
    const meta = element("span", "", "chat-meta");
    const time = element("time", chatClock.format(now));
    time.dateTime = now.toISOString();
    meta.append(element("strong", sender === nick ? t("chat.you") : sender), " ", time);
    message.append(meta, " ", element("span", text));
    messages.append(message);
    if (messages.children.length > 50) messages.firstChild.remove();
    messages.scrollTop = messages.scrollHeight;
  }

  input.oninput = () => input.setCustomValidity("");
  form.onsubmit = event => {
    event.preventDefault();
    const recipients = peers();
    const text = input.value.replace(/[\x00-\x1f\x7f]/g, " ").trim();
    if (!recipients.length || !text) return;
    if (new TextEncoder().encode(text).length > 240) {
      input.setCustomValidity(t("chat.tooLong"));
      input.reportValidity();
      return;
    }
    for (const recipient of recipients) send(recipient, text);
    add(nick, text);
    input.value = "";
  };

  return {
    add,
    relabel,
    // A new room starts an empty chat; coming back to the same room (a reload)
    // brings its messages back.
    clear(room = "") {
      messages.replaceChildren();
      input.value = "";
      unread = 0;
      const stored = readLog();
      log = room && stored?.room === room ? stored : { room, messages: [] };
      for (const entry of log.messages) {
        const time = new Date(entry.time);
        if (typeof entry.sender === "string" && typeof entry.text === "string" && !Number.isNaN(time.getTime())) {
          render(entry.sender, entry.text, time);
        }
      }
      writeLog(log);
      show();
    },
    update(visible) {
      panel.hidden = !visible;
      available = visible;
      if (!visible) sheetOpen = false;
      show();
      input.disabled = submit.disabled = !peers().length;
    },
  };
}
