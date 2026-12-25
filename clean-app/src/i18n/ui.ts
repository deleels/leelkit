export function tx(text: string, vars?: Record<string, unknown>): string;
export function tx<T>(text: T, vars?: Record<string, unknown>): T;
export function tx(text: unknown, vars?: Record<string, unknown>): unknown {
  if (typeof text !== 'string') return text;
  return vars ? text.replace(/\{(\w+)\}/g, (all, name: string) => (name in vars ? String(vars[name] ?? '') : all)) : text;
}
