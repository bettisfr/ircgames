import { element, labelWithIcon } from "../ui/controls.js";
import { t } from "../i18n.js";

const chatClock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

export function tableChat(nick, peers, send) {
  const panel = document.querySelector("#chat");
  const messages = document.querySelector("#messages");
  const form = document.querySelector("#chat-form");
  const input = document.querySelector("#chat-message");
  const submit = form.querySelector("button");
  const relabel = () => labelWithIcon(submit, t("chat.send"), "send");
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
    },
    update(visible) {
      panel.hidden = !visible;
      input.disabled = submit.disabled = !peers().length;
    },
  };
}
