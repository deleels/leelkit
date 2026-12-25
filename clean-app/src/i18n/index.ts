import enDict from './locales/en.json';

type Meta = { name: string; shortDesc: string };

const modeTexts: Record<string, Meta> = {};
for (const mod of Object.values(import.meta.glob<{ default: Record<string, Meta> }>('./tools/*.json', { eager: true }))) {
  Object.assign(modeTexts, mod.default);
}
const groupTexts: Record<string, Meta> = enDict.toolGroups;

export function titleCaseSlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((word) => {
      if (/^(pdf|csv|tsv|json|yaml|xml|html|css|js|sql|svg|png|jpg|webp|avif|gif|ico|bmp|url|jwt|ip|ipv6|cidr|utm|http|api|totp|rsa|ssh|qr|ean|upc|dpi|bmi|roi|roas|cpc|cpm|ctr|emi|cagr|sip|vat|exif|mp3|wav)$/i.test(word)) {
        return word.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function getNested(obj: unknown, keyPath: string): unknown {
  if (!obj || typeof obj !== 'object') return undefined;
  const parts = keyPath.split('.');
  let curr: unknown = obj;
  for (const part of parts) {
    if (!curr || typeof curr !== 'object' || !(part in curr)) return undefined;
    curr = (curr as Record<string, unknown>)[part];
  }
  return curr;
}

export function translate(key: string, vars?: Record<string, string | number>): string {
  const raw = getNested(enDict, key);
  if (typeof raw !== 'string') return key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (_, k: string) =>
    vars[k] !== undefined ? String(vars[k]) : `{${k}}`
  );
}

export function getModeMeta(slug: string): Meta {
  const name = modeTexts[slug]?.name || titleCaseSlug(slug);
  return { name, shortDesc: modeTexts[slug]?.shortDesc || `Run ${name} locally in your browser with zero uploads.` };
}

export function getToolMeta(slug: string): Meta {
  return groupTexts[slug] ?? getModeMeta(slug);
}

export function getSectionName(tool: string, section: string): string {
  return translate(`toolSections.${tool}.${section}`);
}

const texts = { t: translate, toolMeta: getToolMeta, modeMeta: getModeMeta };

export function useT() {
  return texts;
}
