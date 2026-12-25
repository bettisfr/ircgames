const paths = {
  create: "M12 5v14M5 12h14",
  people: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M20 21v-2a4 4 0 0 0-2-3.5M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm7 0a4 4 0 0 1-4 4m0-8a4 4 0 0 1 4 4",
  enter: "M5 21h14M5 21V4h14v17M14 12h.01",
  refresh: "M20 7v5h-5M4 17v-5h5m-4.1-3a8 8 0 0 1 13.4-3L20 8M4 16l1.7 2A8 8 0 0 0 19.1 15",
  back: "M9 10V4l-6 7 6 6v-5h6a4 4 0 0 1 4 4v3",
  play: "M8 5v14l12-7Z",
  again: "M19 11a7 7 0 1 0-2 6M19 5v6h-6",
  wait: "M6 3h12M6 21h12m-1-18v4l-5 5 5 5v4M7 3v4l5 5-5 5v4",
  exit: "M10 4H5v16h5M14 7.5 18.5 12 14 16.5M18.5 12H9",
  save: "m5 12 4 4L19 6",
  send: "m3 4 18 8-18 8 4-8-4-8Zm4 8h14",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-5v2m0 14v2M3 12h2m14 0h2M6 6l1.4 1.4m9.2 9.2L18 18M6 18l1.4-1.4m9.2-9.2L18 6",
  moon: "M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z",
  pass: "M7 5v14l9-7Zm12 0v14",
  draw: "M5 8h14M5 16h14",
  cancel: "m6 6 12 12M6 18 18 6",
  chat: "M4 5h16v11H9l-5 4Z",
  expand: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
  shrink: "M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5",
  link: "M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1m2 5a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1",
};

const svgNamespace = "http://www.w3.org/2000/svg";

export function labelWithIcon(node, label, icon) {
  const svg = document.createElementNS(svgNamespace, "svg");
  svg.setAttribute("class", `control-icon control-icon-${icon}`);
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const path = document.createElementNS(svgNamespace, "path");
  path.setAttribute("d", paths[icon]);
  svg.append(path);
  node.classList.add("icon-control");
  node.replaceChildren(svg, document.createTextNode(label));
}

export function element(tag, label = "", classes = "") {
  const node = document.createElement(tag);
  node.className = classes;
  node.textContent = label;
  return node;
}

export function button(label, icon, click, { disabled = false, primary = false } = {}) {
  const node = element("button", "", primary ? "primary" : "");
  node.type = "button";
  labelWithIcon(node, label, icon);
  node.disabled = disabled;
  node.onclick = click;
  return node;
}
