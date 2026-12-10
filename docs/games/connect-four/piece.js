export function connectFourDisc(light) {
  const disc = document.createElement("span");
  disc.className = light ? "disc connect-four-disc light" : "disc connect-four-disc";
  disc.setAttribute("aria-hidden", "true");
  return disc;
}
