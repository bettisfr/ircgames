// Lets the site be installed and open without a network (see ../sw.js). Browsers
// without service workers, or a page not served securely, simply go without.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" })
    .then(() => navigator.serviceWorker.ready)
    .then(({ active }) => {
      // The installed app keeps the bots' engines and nets too, to play without a network.
      const saveBots = () => active.postMessage("save-bots");
      if (matchMedia("(display-mode: standalone)").matches || navigator.standalone) saveBots();
      addEventListener("appinstalled", saveBots);
    })
    .catch(error => console.warn("Service worker not registered:", error));
}
