export function create<K extends keyof SVGElementTagNameMap>(
  parent: Element,
  name: K,
  attrs: Record<string, string | number | undefined> = {},
) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) el.setAttribute(k, String(v));
  parent.append(el);
  return el;
}
export function required<T>(value: T | undefined | null, what: string): T {
  if (value == null) throw Error(`Object study is missing ${what}`);
  return value;
}
