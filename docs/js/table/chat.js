import { element, labelWithIcon } from "../ui/controls.js?v=i18n-cache";
import { t } from "../i18n.js?v=i18n-cache";

const chatClock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

const storageKey = "ircgames-chat";

// The chat starts folded on narrow screens, where it sits below the game,
// unless the player opened or closed it before.
function startsCollapsed() {
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored) return stored === "collapsed";
  } catch {
    // Storage can be refused; fall back to the screen size.
  }
  return !matchMedia("(min-width: 47rem)").matches;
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
  let collapsed = startsCollapsed();
  let unread = 0;

  function show() {
    panel.classList.toggle("chat-collapsed", collapsed);
    toggle.setAttribute("aria-expanded", String(!collapsed));
    toggleLabel.textContent = t(collapsed ? "chat.show" : "chat.hide");
    badge.hidden = !collapsed || !unread;
    badge.textContent = String(unread);
    badge.title = t("chat.unread", { count: unread });
    const action = `${toggleLabel.textContent}: ${t("chat.title")}`;
    toggle.setAttribute("aria-label", collapsed && unread ? `${action}, ${t("chat.unread", { count: unread })}` : action);
  }

  toggle.onclick = () => {
    collapsed = !collapsed;
    if (!collapsed) unread = 0;
    try {
      localStorage.setItem(storageKey, collapsed ? "collapsed" : "open");
    } catch {
      // The choice then lasts for this page.
    }
    show();
    if (!collapsed) {
      messages.scrollTop = messages.scrollHeight;
      input.focus();
    }
  };

  const relabel = () => {
    labelWithIcon(submit, t("chat.send"), "send");
    show();
  };
  relabel();

  function add(sender, text) {
    const now = new Date();
    const message = element("li");
    const meta = element("span", "", "chat-meta");
    const time = element("time", chatClock.format(now));
    time.dateTime = now.toISOString();
    meta.append(element("strong", sender === nick ? t("chat.you") : sender), " ", time);
    message.append(meta, " ", element("span", text));
    messages.append(message);
    if (messages.children.length > 50) messages.firstChild.remove();
    messages.scrollTop = messages.scrollHeight;
    if (collapsed && sender !== nick) {
      unread++;
      show();
    }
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
    clear() {
      messages.replaceChildren();
      input.value = "";
      unread = 0;
      show();
    },
    update(visible) {
      panel.hidden = !visible;
      input.disabled = submit.disabled = !peers().length;
    },
  };
}
