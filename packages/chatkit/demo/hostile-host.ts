// `?host=hostile`: the demo inside a product's own base styles, the kind that
// style bare elements (a focus ring on every control, a rounded textarea, a
// 44px link). The browser tests load it and measure that none of it reaches
// into chatkit's own parts. One stylesheet for every demo page.
export const HOSTILE_HOST_CSS = `
  p { margin-bottom: 1rem; line-height: 1.625; }
  a { min-height: 44px; min-width: 44px; }
  h2 { font-size: 1.5rem; margin-bottom: 0.75rem; }
  img { height: auto; }
  textarea, input[type="text"] { min-height: 44px; border-radius: 6px; font-size: 16px !important; }
  *:focus-visible { outline: none; box-shadow: 0 0 0 2px #fff, 0 0 0 4px #999; }
`;

/** Add the hostile stylesheet when the page asks for it. Returns whether it did. */
export function applyHostileHost(
  params: URLSearchParams = new URLSearchParams(location.search),
): boolean {
  if (params.get("host") !== "hostile") return false;
  const style = document.createElement("style");
  style.textContent = HOSTILE_HOST_CSS;
  document.head.append(style);
  return true;
}
