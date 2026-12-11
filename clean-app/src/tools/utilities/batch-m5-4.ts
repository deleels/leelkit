import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m5-4-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'add-days',
    category: 'utilities',
    milestone: 'M5.4',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['add days', 'subtract days', 'date arithmetic', 'calendar', 'weeks', 'months'],
    load: loadUi
  },
  {
    slug: 'age-calculator',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['age', 'birthday', 'chronological age', 'days alive', 'next birthday'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'barcode-generator',
    category: 'utilities',
    milestone: 'M5.4',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['barcode', 'code128', 'code39', 'itf', 'msi', 'svg', 'png'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'countdown-timer',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['countdown', 'target date', 'event timer', 'days until', 'launch'],
    load: loadUi
  },
  {
    slug: 'date-difference',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['date difference', 'days between', 'duration', 'calendar span', 'weekdays'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'dice-roller',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['dice', 'd20', 'd6', 'dnd', 'rpg', 'random', 'roll'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'duration-calculator',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['duration', 'elapsed time', 'hours', 'minutes', 'seconds', 'interval'],
    load: loadUi
  },
  {
    slug: 'ean-barcode',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['ean-13', 'ean-8', 'ean', 'barcode', 'check digit', 'retail', 'gtin'],
    load: loadUi
  },
  {
    slug: 'iso-8601-formatter',
    category: 'utilities',
    milestone: 'M5.4',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['iso 8601', 'rfc 3339', 'utc', 'week date', 'ordinal date', 'timestamp'],
    load: loadUi
  },
  {
    slug: 'pomodoro-timer',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['pomodoro', 'focus', 'break', 'productivity', 'timer', 'interval'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'qr-generator',
    category: 'utilities',
    milestone: 'M5.4',
    accepts: { extensions: ['.txt', '.url'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['qr', 'qr code', 'svg', 'png', 'url', 'barcode', 'error correction'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'qr-scanner',
    category: 'utilities',
    milestone: 'M5.4',
    accepts: {
      extensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.bmp'],
      kinds: ['png', 'jpeg', 'webp', 'gif', 'svg', 'bmp'],
      mimes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml', 'image/bmp']
    },
    keywords: ['qr scanner', 'qr reader', 'decode qr', 'camera', 'image upload'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'random-color',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['random color', 'hex', 'rgb', 'hsl', 'palette', 'swatch'],
    load: loadUi
  },
  {
    slug: 'random-name',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['random name', 'name generator', 'character', 'username', 'persona'],
    load: loadUi
  },
  {
    slug: 'random-number',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['random number', 'rng', 'csprng', 'integer', 'decimal', 'lotto'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'random-picker',
    category: 'utilities',
    milestone: 'M5.4',
    accepts: { extensions: ['.txt', '.csv'], kinds: ['text'], mimes: ['text/plain', 'text/csv'] },
    keywords: ['random picker', 'raffle', 'draw', 'shuffle', 'wheel', 'winner'],
    load: loadUi
  },
  {
    slug: 'relative-time',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['relative time', 'time ago', 'humanize', 'intl', 'countdown'],
    load: loadUi
  },
  {
    slug: 'stopwatch',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['stopwatch', 'lap timer', 'split', 'chronograph', 'milliseconds'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'time-calculator',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['time calculator', 'add hours', 'subtract minutes', 'hh:mm:ss', 'timesheet'],
    load: loadUi
  },
  {
    slug: 'timer',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['timer', 'alarm', 'chime', 'kitchen timer', 'countdown'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'timezone-converter',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['timezone', 'utc', 'est', 'pst', 'ist', 'jst', 'dst', 'meeting'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'unix-timestamp',
    category: 'utilities',
    milestone: 'M5.4',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['unix timestamp', 'epoch', 'posix', 'milliseconds', 'utc', 'date'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'upc-barcode',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['upc', 'upc-a', 'barcode', 'check digit', 'product code', 'retail'],
    load: loadUi
  },
  {
    slug: 'vcard-qr',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['vcard', 'contact qr', 'business card', 'qr code', 'vcf'],
    load: loadUi
  },
  {
    slug: 'week-number',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['week number', 'iso 8601', 'week of year', 'day of year', 'quarter'],
    load: loadUi
  },
  {
    slug: 'wifi-qr',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['wifi qr', 'ssid', 'wpa', 'network share', 'qr code'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'working-days',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['working days', 'business days', 'holidays', 'weekdays', 'workdays'],
    load: loadUi
  },
  {
    slug: 'world-clock',
    category: 'utilities',
    milestone: 'M5.4',
    keywords: ['world clock', 'timezones', 'cities', 'live clock', 'utc offset'],
    featured: true,
    load: loadUi
  }
];

export default TOOLS;
