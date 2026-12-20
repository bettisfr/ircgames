const namespace = "http://www.w3.org/2000/svg";

export function svgElement(tag, attributes = {}, parent) {
  const node = document.createElementNS(namespace, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (parent) parent.append(node);
  return node;
}

export function svgText(value, attributes, parent) {
  const node = svgElement("text", attributes, parent);
  node.textContent = value;
  return node;
}
