{
  const toggle = document.querySelector("#theme-toggle");
  const apply = theme => {
    document.documentElement.dataset.theme = theme;
    toggle.textContent = theme === "light" ? "Dark theme" : "Light theme";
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
}
