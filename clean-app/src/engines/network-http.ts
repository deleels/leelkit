export interface ParsedHttpRequest {
  method: string;
  url: string;
  headers: Array<{ key: string; value: string }>;
  queryParams: Array<{ key: string; value: string }>;
  body: string;
  bodyType: 'none' | 'raw' | 'json' | 'form-urlencoded' | 'multipart';
  formFields: Array<{ key: string; value: string }>;
  basicAuth?: { username: string; password: string };
  followRedirects: boolean;
  insecure: boolean;
  compressed: boolean;
  warnings: string[];
}

export interface SubnetV4Result {
  inputIp: string;
  cidr: number;
  networkAddress: string;
  broadcastAddress: string;
  subnetMask: string;
  wildcardMask: string;
  firstUsable: string;
  lastUsable: string;
  totalAddresses: number;
  usableHosts: number;
  ipClass: 'A' | 'B' | 'C' | 'D' | 'E';
  scope: string;
  binaryIp: string;
  binaryMask: string;
  hexIp: string;
  integerIp: number;
  cidrNotation: string;
}

export interface SplitCidrBlock {
  index: number;
  cidr: string;
  network: string;
  broadcast?: string;
  firstUsable: string;
  lastUsable: string;
  totalAddresses: string;
  usableHosts: string;
}

export interface CidrSplitResult {
  version: 4 | 6;
  parentCidr: string;
  targetPrefix: number;
  totalSubnets: string;
  displayedCount: number;
  truncated: boolean;
  subnets: SplitCidrBlock[];
}

export interface Ipv6Result {
  input: string;
  prefix: number;
  expanded: string;
  compressed: string;
  cidrNotation: string;
  networkAddress: string;
  networkExpanded: string;
  lastAddress: string;
  lastExpanded: string;
  totalAddresses: string;
  scope: string;
  solicitedNodeMulticast: string;
  reversePtr: string;
  hexInteger: string;
  decimalInteger: string;
  binaryGroups: string;
}

export interface IpConvertResult {
  version: 4 | 6;
  detectedFormat: string;
  canonical: string;
  decimal: string;
  hex: string;
  binary: string;
  octal?: string;
  expanded?: string;
  ipv4Mapped?: string;
  ipv4InIpv6Hex?: string;
  reversePtr: string;
  scope: string;
}

export interface ParsedUrlResult {
  href: string;
  protocol: string;
  username: string;
  password: string;
  origin: string;
  host: string;
  hostname: string;
  port: string;
  pathname: string;
  segments: string[];
  search: string;
  queryParams: Array<{ key: string; value: string }>;
  hash: string;
  tld: string;
  isIpHost: boolean;
}

export interface UrlCleanItem {
  original: string;
  cleaned: string;
  removedParams: Array<{ key: string; value: string }>;
  changed: boolean;
  error?: string;
}

export interface ParsedGitHubUrl {
  kind:
    | 'repo'
    | 'tree'
    | 'blob'
    | 'commit'
    | 'pull'
    | 'issue'
    | 'issues-list'
    | 'pulls-list'
    | 'release'
    | 'releases'
    | 'actions'
    | 'raw'
    | 'gist'
    | 'profile'
    | 'other';
  owner: string;
  repo: string;
  ref?: string;
  path?: string;
  lineRange?: string;
  number?: string;
  sha?: string;
  gistId?: string;
  httpsCloneUrl?: string;
  sshCloneUrl?: string;
  rawFileUrl?: string;
  apiUrl?: string;
  ghCliCommand?: string;
  canonicalWebUrl: string;
}

export interface HttpStatusEntry {
  code: number;
  phrase: string;
  category: '1xx' | '2xx' | '3xx' | '4xx' | '5xx';
  categoryName: string;
  summary: string;
  cacheable: boolean;
  retryable: boolean;
  spec: string;
}

export interface HttpHeaderEntry {
  name: string;
  direction: 'Request' | 'Response' | 'Both';
  category: 'Auth' | 'Caching' | 'CORS' | 'Content' | 'Security' | 'Routing' | 'Conditional' | 'Transport';
  description: string;
  example: string;
}

export interface MimeTypeEntry {
  mime: string;
  extensions: string[];
  category: 'Web' | 'Data' | 'Image' | 'Audio' | 'Video' | 'Document' | 'Font' | 'Archive' | 'Binary';
  description: string;
  isText: boolean;
  compressible: boolean;
}

// ============================================================================
// IPv4 & IPv6 Math Utilities (BigInt for 128-bit IPv6, uint32 for IPv4)
// ============================================================================

const IPV6_MAX = (1n << 128n) - 1n;

export function parseIpv4ToInt(raw: string): number {
  const s = raw.trim();
  const parts = s.split('.');
  if (parts.length !== 4) {
    throw new Error(`Invalid IPv4 address "${raw}": expected 4 dot-separated octets.`);
  }
  let acc = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) {
      throw new Error(`Invalid IPv4 octet "${part}" in "${raw}".`);
    }
    if (part.length > 1 && part.startsWith('0')) {
      throw new Error(`Invalid leading zero in IPv4 octet "${part}".`);
    }
    const num = Number(part);
    if (num < 0 || num > 255) {
      throw new Error(`IPv4 octet ${num} out of range (0–255).`);
    }
    acc = (acc << 8) | num;
  }
  return acc >>> 0;
}

export function intToIpv4(n: number): string {
  const u = n >>> 0;
  return [(u >>> 24) & 0xff, (u >>> 16) & 0xff, (u >>> 8) & 0xff, u & 0xff].join('.');
}

export function prefixToMaskV4(prefix: number): number {
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    throw new Error(`Invalid IPv4 prefix /${prefix}: must be 0–32.`);
  }
  if (prefix === 0) return 0;
  return (0xffffffff << (32 - prefix)) >>> 0;
}

export function maskV4ToPrefix(maskStr: string): number {
  const maskInt = parseIpv4ToInt(maskStr);
  let seenZero = false;
  let ones = 0;
  for (let bit = 31; bit >= 0; bit--) {
    const isOne = ((maskInt >>> bit) & 1) === 1;
    if (isOne) {
      if (seenZero) {
        throw new Error(`Non-contiguous subnet mask "${maskStr}".`);
      }
      ones++;
    } else {
      seenZero = true;
    }
  }
  return ones;
}

export function classifyIpv4Scope(ipInt: number): { ipClass: 'A' | 'B' | 'C' | 'D' | 'E'; scope: string } {
  const first = (ipInt >>> 24) & 0xff;
  const second = (ipInt >>> 16) & 0xff;
  const ipClass: 'A' | 'B' | 'C' | 'D' | 'E' =
    first < 128 ? 'A' : first < 192 ? 'B' : first < 224 ? 'C' : first < 240 ? 'D' : 'E';

  if (first === 10) return { ipClass, scope: 'Private (RFC 1918)' };
  if (first === 172 && second >= 16 && second <= 31) return { ipClass, scope: 'Private (RFC 1918)' };
  if (first === 192 && second === 168) return { ipClass, scope: 'Private (RFC 1918)' };
  if (first === 127) return { ipClass, scope: 'Loopback (RFC 1122)' };
  if (first === 169 && second === 254) return { ipClass, scope: 'Link-Local (RFC 3927)' };
  if (first === 100 && second >= 64 && second <= 127) return { ipClass, scope: 'Shared CGNAT (RFC 6598)' };
  if (first === 0) return { ipClass, scope: 'This Network (RFC 1122)' };
  if (first >= 224 && first <= 239) return { ipClass, scope: 'Multicast (RFC 5771)' };
  if (first >= 240) return { ipClass, scope: 'Reserved / Future Use' };
  if (first === 192 && second === 0 && ((ipInt >>> 8) & 0xff) === 2) return { ipClass, scope: 'Documentation TEST-NET-1' };
  if (first === 198 && second === 51 && ((ipInt >>> 8) & 0xff) === 100) return { ipClass, scope: 'Documentation TEST-NET-2' };
  if (first === 203 && second === 0 && ((ipInt >>> 8) & 0xff) === 113) return { ipClass, scope: 'Documentation TEST-NET-3' };
  return { ipClass, scope: 'Public / Global Routable' };
}

export function calculateIpv4Subnet(input: string, maskOrPrefix?: string): SubnetV4Result {
  const trimmed = input.trim();
  if (!trimmed) throw new Error('Enter an IPv4 address or CIDR block (e.g. 192.168.1.42/24).');

  let ipPart = trimmed;
  let cidr: number | undefined;

  if (trimmed.includes('/')) {
    const [left, right, ...rest] = trimmed.split('/');
    if (rest.length > 0 || !right) throw new Error(`Invalid CIDR syntax "${trimmed}".`);
    ipPart = left.trim();
    cidr = right.includes('.') ? maskV4ToPrefix(right.trim()) : Number(right.trim());
  } else if (maskOrPrefix && maskOrPrefix.trim()) {
    const m = maskOrPrefix.trim().replace(/^\//, '');
    cidr = m.includes('.') ? maskV4ToPrefix(m) : Number(m);
  } else {
    cidr = 24;
  }

  if (!Number.isInteger(cidr) || cidr < 0 || cidr > 32) {
    throw new Error(`Invalid CIDR prefix "${cidr}": must be an integer 0–32.`);
  }

  const ipInt = parseIpv4ToInt(ipPart);
  const maskInt = prefixToMaskV4(cidr);
  const wildcardInt = (~maskInt) >>> 0;
  const networkInt = (ipInt & maskInt) >>> 0;
  const broadcastInt = (networkInt | wildcardInt) >>> 0;
  const totalAddresses = Math.pow(2, 32 - cidr);

  let firstUsableInt = networkInt;
  let lastUsableInt = broadcastInt;
  let usableHosts = totalAddresses;

  if (cidr === 32) {
    firstUsableInt = networkInt;
    lastUsableInt = networkInt;
    usableHosts = 1;
  } else if (cidr === 31) {
    // RFC 3021 point-to-point link
    firstUsableInt = networkInt;
    lastUsableInt = broadcastInt;
    usableHosts = 2;
  } else {
    firstUsableInt = (networkInt + 1) >>> 0;
    lastUsableInt = (broadcastInt - 1) >>> 0;
    usableHosts = Math.max(0, totalAddresses - 2);
  }

  const { ipClass, scope } = classifyIpv4Scope(ipInt);
  const toBinOctets = (v: number) =>
    [24, 16, 8, 0].map((s) => ((v >>> s) & 0xff).toString(2).padStart(8, '0')).join('.');

  return {
    inputIp: intToIpv4(ipInt),
    cidr,
    networkAddress: intToIpv4(networkInt),
    broadcastAddress: intToIpv4(broadcastInt),
    subnetMask: intToIpv4(maskInt),
    wildcardMask: intToIpv4(wildcardInt),
    firstUsable: intToIpv4(firstUsableInt),
    lastUsable: intToIpv4(lastUsableInt),
    totalAddresses,
    usableHosts,
    ipClass,
    scope,
    binaryIp: toBinOctets(ipInt),
    binaryMask: toBinOctets(maskInt),
    hexIp: '0x' + ipInt.toString(16).toUpperCase().padStart(8, '0'),
    integerIp: ipInt,
    cidrNotation: `${intToIpv4(networkInt)}/${cidr}`
  };
}

export function parseIpv6ToBigInt(raw: string): bigint {
  let s = raw.trim();
  if (!s) throw new Error('Empty IPv6 address.');
  // Strip optional zone ID (%eth0)
  const zoneIdx = s.indexOf('%');
  if (zoneIdx !== -1) s = s.slice(0, zoneIdx);
  // Strip optional brackets [::1]
  if (s.startsWith('[') && s.endsWith(']')) {
    s = s.slice(1, -1);
  }

  // Handle embedded IPv4 suffix like ::ffff:192.0.2.128
  const lastColon = s.lastIndexOf(':');
  if (lastColon !== -1 && s.slice(lastColon + 1).includes('.')) {
    const ipv4Int = parseIpv4ToInt(s.slice(lastColon + 1));
    const hi = ((ipv4Int >>> 16) & 0xffff).toString(16);
    const lo = (ipv4Int & 0xffff).toString(16);
    s = `${s.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const doubleColonParts = s.split('::');
  if (doubleColonParts.length > 2) {
    throw new Error(`Invalid IPv6 address "${raw}": multiple "::" compressions.`);
  }

  let groups: string[];
  if (doubleColonParts.length === 2) {
    const left = doubleColonParts[0] ? doubleColonParts[0].split(':') : [];
    const right = doubleColonParts[1] ? doubleColonParts[1].split(':') : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 1) {
      throw new Error(`Invalid IPv6 address "${raw}": too many hextets around "::".`);
    }
    groups = [...left, ...Array<string>(missing).fill('0'), ...right];
  } else {
    groups = s.split(':');
    if (groups.length !== 8) {
      throw new Error(`Invalid IPv6 address "${raw}": expected 8 hextets, got ${groups.length}.`);
    }
  }

  let value = 0n;
  for (const g of groups) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(g)) {
      throw new Error(`Invalid IPv6 hextet "${g}" in "${raw}".`);
    }
    value = (value << 16n) | BigInt(parseInt(g, 16));
  }
  return value;
}

export function bigIntToIpv6Expanded(val: bigint): string {
  if (val < 0n || val > IPV6_MAX) throw new Error('IPv6 integer out of 128-bit range.');
  const hextets: string[] = [];
  for (let i = 7; i >= 0; i--) {
    const h = Number((val >> BigInt(i * 16)) & 0xffffn);
    hextets.push(h.toString(16).padStart(4, '0'));
  }
  return hextets.join(':');
}

export function bigIntToIpv6Compressed(val: bigint): string {
  if (val < 0n || val > IPV6_MAX) throw new Error('IPv6 integer out of 128-bit range.');
  const nums: number[] = [];
  for (let i = 7; i >= 0; i--) {
    nums.push(Number((val >> BigInt(i * 16)) & 0xffffn));
  }

  // RFC 5952: longest run of >= 2 zero hextets (leftmost wins ties)
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let i = 0; i < 8; i++) {
    if (nums[i] === 0) {
      if (curStart === -1) curStart = i;
      curLen++;
      if (curLen > bestLen) {
        bestStart = curStart;
        bestLen = curLen;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  if (bestLen < 2) bestStart = -1;

  const parts: string[] = [];
  for (let i = 0; i < 8; ) {
    if (i === bestStart) {
      parts.push('');
      if (i === 0) parts.push('');
      i += bestLen;
      if (i === 8) parts.push('');
    } else {
      parts.push(nums[i].toString(16));
      i++;
    }
  }
  return parts.join(':');
}

export function classifyIpv6Scope(val: bigint): string {
  if (val === 0n) return 'Unspecified (::/128)';
  if (val === 1n) return 'Loopback (::1/128)';
  const first16 = Number((val >> 112n) & 0xffffn);
  const first32 = Number((val >> 96n) & 0xffffffffn);
  const top96 = val >> 32n;
  if (top96 === 0xffffn) return 'IPv4-Mapped IPv6 (::ffff:0:0/96)';
  if ((first16 & 0xfe00) === 0xfc00) return 'Unique Local Unicast (fc00::/7)';
  if ((first16 & 0xffc0) === 0xfe80) return 'Link-Local Unicast (fe80::/10)';
  if ((first16 & 0xff00) === 0xff00) return 'Multicast (ff00::/8)';
  if (first32 === 0x20010db8) return 'Documentation (2001:db8::/32)';
  if (first16 === 0x2002) return '6to4 Transition (2002::/16)';
  if ((first16 & 0xe000) === 0x2000) return 'Global Unicast (2000::/3)';
  return 'Reserved / Unassigned';
}

export function calculateIpv6Subnet(input: string, prefixOverride?: number): Ipv6Result {
  const trimmed = input.trim();
  if (!trimmed) throw new Error('Enter an IPv6 address or CIDR block (e.g. 2001:db8:abcd::1/48).');

  let addrPart = trimmed;
  let prefix = prefixOverride ?? 64;

  if (trimmed.includes('/')) {
    const [left, right, ...rest] = trimmed.split('/');
    if (rest.length > 0 || !right) throw new Error(`Invalid IPv6 CIDR "${trimmed}".`);
    addrPart = left.trim();
    if (!/^\d+$/.test(right.trim())) throw new Error(`Invalid IPv6 prefix "${right}".`);
    prefix = Number(right.trim());
  }

  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 128) {
    throw new Error(`Invalid IPv6 prefix /${prefix}: must be 0–128.`);
  }

  const val = parseIpv6ToBigInt(addrPart);
  const hostBits = 128 - prefix;
  const hostMask = hostBits === 0 ? 0n : (1n << BigInt(hostBits)) - 1n;
  const netMask = IPV6_MAX ^ hostMask;
  const netVal = val & netMask;
  const lastVal = netVal | hostMask;
  const totalAddresses = 1n << BigInt(hostBits);

  const solicitedLow24 = val & 0xffffffn;
  const solicited = bigIntToIpv6Compressed((0xff02n << 112n) | (1n << 32n) | (0xffn << 24n) | solicitedLow24);

  const expanded = bigIntToIpv6Expanded(val);
  const hexNibbles = expanded.replace(/:/g, '');
  const reversePtr = hexNibbles.split('').reverse().join('.') + '.ip6.arpa';
  const binaryGroups = Array.from({ length: 8 }, (_, idx) =>
    Number((val >> BigInt((7 - idx) * 16)) & 0xffffn)
      .toString(2)
      .padStart(16, '0')
  ).join(':');

  return {
    input: trimmed,
    prefix,
    expanded,
    compressed: bigIntToIpv6Compressed(val),
    cidrNotation: `${bigIntToIpv6Compressed(netVal)}/${prefix}`,
    networkAddress: bigIntToIpv6Compressed(netVal),
    networkExpanded: bigIntToIpv6Expanded(netVal),
    lastAddress: bigIntToIpv6Compressed(lastVal),
    lastExpanded: bigIntToIpv6Expanded(lastVal),
    totalAddresses: totalAddresses.toLocaleString('en-US'),
    scope: classifyIpv6Scope(val),
    solicitedNodeMulticast: solicited,
    reversePtr,
    hexInteger: '0x' + hexNibbles.toUpperCase(),
    decimalInteger: val.toString(10),
    binaryGroups
  };
}

export function splitCidr(cidrInput: string, targetPrefix: number, maxDisplay = 256): CidrSplitResult {
  const trimmed = cidrInput.trim();
  if (!trimmed.includes('/')) {
    throw new Error('Provide a CIDR block with prefix length (e.g. 10.0.0.0/22 or 2001:db8::/48).');
  }
  const [addrPart, prefixPart] = trimmed.split('/');
  const basePrefix = Number(prefixPart);
  const isV6 = addrPart.includes(':');

  if (isV6) {
    if (!Number.isInteger(basePrefix) || basePrefix < 0 || basePrefix > 128) {
      throw new Error(`Invalid IPv6 prefix /${prefixPart}.`);
    }
    if (!Number.isInteger(targetPrefix) || targetPrefix < basePrefix || targetPrefix > 128) {
      throw new Error(`New IPv6 prefix /${targetPrefix} must be between /${basePrefix} and /128.`);
    }
    const baseVal = parseIpv6ToBigInt(addrPart);
    const baseHostBits = 128 - basePrefix;
    const netStart = baseVal & (IPV6_MAX ^ ((1n << BigInt(baseHostBits)) - 1n));
    const count = 1n << BigInt(targetPrefix - basePrefix);
    const step = 1n << BigInt(128 - targetPrefix);
    const displayCount = count > BigInt(maxDisplay) ? maxDisplay : Number(count);
    const subnets: SplitCidrBlock[] = [];
    for (let i = 0; i < displayCount; i++) {
      const start = netStart + BigInt(i) * step;
      const end = start + step - 1n;
      const netStr = bigIntToIpv6Compressed(start);
      subnets.push({
        index: i + 1,
        cidr: `${netStr}/${targetPrefix}`,
        network: netStr,
        firstUsable: netStr,
        lastUsable: bigIntToIpv6Compressed(end),
        totalAddresses: step.toLocaleString('en-US'),
        usableHosts: step.toLocaleString('en-US')
      });
    }
    return {
      version: 6,
      parentCidr: `${bigIntToIpv6Compressed(netStart)}/${basePrefix}`,
      targetPrefix,
      totalSubnets: count.toLocaleString('en-US'),
      displayedCount: displayCount,
      truncated: count > BigInt(maxDisplay),
      subnets
    };
  }

  if (!Number.isInteger(basePrefix) || basePrefix < 0 || basePrefix > 32) {
    throw new Error(`Invalid IPv4 prefix /${prefixPart}.`);
  }
  if (!Number.isInteger(targetPrefix) || targetPrefix < basePrefix || targetPrefix > 32) {
    throw new Error(`New IPv4 prefix /${targetPrefix} must be between /${basePrefix} and /32.`);
  }

  const baseInt = parseIpv4ToInt(addrPart);
  const netStart = (baseInt & prefixToMaskV4(basePrefix)) >>> 0;
  const count = Math.pow(2, targetPrefix - basePrefix);
  const step = Math.pow(2, 32 - targetPrefix);
  const displayCount = Math.min(count, maxDisplay);
  const subnets: SplitCidrBlock[] = [];

  for (let i = 0; i < displayCount; i++) {
    const start = (netStart + i * step) >>> 0;
    const end = (start + step - 1) >>> 0;
    const first = targetPrefix >= 31 ? start : (start + 1) >>> 0;
    const last = targetPrefix >= 31 ? end : (end - 1) >>> 0;
    const usable = targetPrefix === 32 ? 1 : targetPrefix === 31 ? 2 : Math.max(0, step - 2);
    const netStr = intToIpv4(start);
    subnets.push({
      index: i + 1,
      cidr: `${netStr}/${targetPrefix}`,
      network: netStr,
      broadcast: intToIpv4(end),
      firstUsable: intToIpv4(first),
      lastUsable: intToIpv4(last),
      totalAddresses: step.toLocaleString('en-US'),
      usableHosts: usable.toLocaleString('en-US')
    });
  }

  return {
    version: 4,
    parentCidr: `${intToIpv4(netStart)}/${basePrefix}`,
    targetPrefix,
    totalSubnets: count.toLocaleString('en-US'),
    displayedCount: displayCount,
    truncated: count > maxDisplay,
    subnets
  };
}

export function ipRangeToCidr(startRaw: string, endRaw?: string): { version: 4 | 6; start: string; end: string; cidrs: string[]; totalAddresses: string } {
  let aStr = startRaw.trim();
  let bStr = endRaw?.trim() ?? '';
  if (!bStr) {
    const split = aStr.split(/\s*(?:-|\.\.|to|,|\n)\s*/i).filter(Boolean);
    if (split.length !== 2) {
      throw new Error('Provide start and end IP addresses (e.g. 192.168.1.0 - 192.168.1.255).');
    }
    aStr = split[0];
    bStr = split[1];
  }

  const isV6 = aStr.includes(':') || bStr.includes(':');
  if (isV6) {
    if (!aStr.includes(':') || !bStr.includes(':')) {
      throw new Error('Both start and end addresses must be the same IP version (IPv4 or IPv6).');
    }
    let start = parseIpv6ToBigInt(aStr);
    let end = parseIpv6ToBigInt(bStr);
    if (start > end) [start, end] = [end, start];
    const total = end - start + 1n;
    const cidrs: string[] = [];
    let cur = start;
    while (cur <= end) {
      let stepBits = 0n;
      while (
        stepBits < 128n &&
        (cur & (1n << stepBits)) === 0n &&
        cur + (1n << (stepBits + 1n)) - 1n <= end
      ) {
        stepBits++;
      }
      const prefix = 128 - Number(stepBits);
      cidrs.push(`${bigIntToIpv6Compressed(cur)}/${prefix}`);
      cur += 1n << stepBits;
    }
    return {
      version: 6,
      start: bigIntToIpv6Compressed(start),
      end: bigIntToIpv6Compressed(end),
      cidrs,
      totalAddresses: total.toLocaleString('en-US')
    };
  }

  let start = BigInt(parseIpv4ToInt(aStr));
  let end = BigInt(parseIpv4ToInt(bStr));
  if (start > end) [start, end] = [end, start];
  const total = end - start + 1n;
  const cidrs: string[] = [];
  let cur = start;
  while (cur <= end) {
    let stepBits = 0n;
    while (
      stepBits < 32n &&
      (cur & (1n << stepBits)) === 0n &&
      cur + (1n << (stepBits + 1n)) - 1n <= end
    ) {
      stepBits++;
    }
    const prefix = 32 - Number(stepBits);
    cidrs.push(`${intToIpv4(Number(cur))}/${prefix}`);
    cur += 1n << stepBits;
  }

  return {
    version: 4,
    start: intToIpv4(Number(start)),
    end: intToIpv4(Number(end)),
    cidrs,
    totalAddresses: total.toLocaleString('en-US')
  };
}

export function convertIpFormats(raw: string): IpConvertResult {
  const s = raw.trim();
  if (!s) throw new Error('Enter an IPv4, IPv6, integer, hex, or binary IP value.');

  // Dotted binary IPv4
  if (/^[01]{8}(\.[01]{8}){3}$/.test(s)) {
    const parts = s.split('.').map((b) => parseInt(b, 2));
    const intVal = ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
    return buildV4ConvertResult(intVal, 'Dotted Binary IPv4');
  }

  // Raw 32-bit binary
  if (/^[01]{32}$/.test(s)) {
    const intVal = parseInt(s, 2) >>> 0;
    return buildV4ConvertResult(intVal, '32-bit Binary');
  }

  // Raw 128-bit binary
  if (/^[01]{128}$/.test(s)) {
    const big = BigInt('0b' + s);
    return buildV6ConvertResult(big, '128-bit Binary');
  }

  // Hex 0x...
  if (/^0x[0-9a-fA-F]+$/i.test(s)) {
    const big = BigInt(s);
    if (big <= 0xffffffffn && s.length <= 10) {
      return buildV4ConvertResult(Number(big), 'Hexadecimal (32-bit)');
    }
    if (big <= IPV6_MAX) {
      return buildV6ConvertResult(big, 'Hexadecimal (128-bit)');
    }
    throw new Error('Hex value exceeds 128-bit IPv6 range.');
  }

  // Dotted octal IPv4 (e.g. 0177.0.0.1)
  if (/^0[0-7]+\.[0-7]+\.[0-7]+\.[0-7]+$/.test(s)) {
    const octs = s.split('.').map((p) => parseInt(p, 8));
    if (octs.every((n) => n >= 0 && n <= 255)) {
      const intVal = ((octs[0] << 24) | (octs[1] << 16) | (octs[2] << 8) | octs[3]) >>> 0;
      return buildV4ConvertResult(intVal, 'Dotted Octal IPv4');
    }
  }

  // Pure integer
  if (/^\d+$/.test(s)) {
    const big = BigInt(s);
    if (big <= 0xffffffffn) {
      return buildV4ConvertResult(Number(big), '32-bit Integer');
    }
    if (big <= IPV6_MAX) {
      return buildV6ConvertResult(big, '128-bit Integer');
    }
    throw new Error('Integer exceeds 128-bit IPv6 maximum.');
  }

  // IPv6 literal
  if (s.includes(':')) {
    const big = parseIpv6ToBigInt(s);
    return buildV6ConvertResult(big, 'IPv6 Address');
  }

  // Standard IPv4 dotted decimal
  const intVal = parseIpv4ToInt(s);
  return buildV4ConvertResult(intVal, 'IPv4 Dotted Decimal');
}

function buildV4ConvertResult(intVal: number, detectedFormat: string): IpConvertResult {
  const u = intVal >>> 0;
  const canonical = intToIpv4(u);
  const octets = [24, 16, 8, 0].map((s) => (u >>> s) & 0xff);
  const hex = '0x' + u.toString(16).toUpperCase().padStart(8, '0');
  const binary = octets.map((o) => o.toString(2).padStart(8, '0')).join('.');
  const octal = octets.map((o) => '0' + o.toString(8).padStart(3, '0')).join('.');
  const hi = ((u >>> 16) & 0xffff).toString(16).padStart(4, '0');
  const lo = (u & 0xffff).toString(16).padStart(4, '0');
  const { scope } = classifyIpv4Scope(u);

  return {
    version: 4,
    detectedFormat,
    canonical,
    decimal: String(u),
    hex,
    binary,
    octal,
    ipv4Mapped: `::ffff:${canonical}`,
    ipv4InIpv6Hex: `0000:0000:0000:0000:0000:ffff:${hi}:${lo}`,
    reversePtr: [...octets].reverse().join('.') + '.in-addr.arpa',
    scope
  };
}

function buildV6ConvertResult(big: bigint, detectedFormat: string): IpConvertResult {
  const compressed = bigIntToIpv6Compressed(big);
  const expanded = bigIntToIpv6Expanded(big);
  const hexNibbles = expanded.replace(/:/g, '');
  const binary = Array.from({ length: 8 }, (_, idx) =>
    Number((big >> BigInt((7 - idx) * 16)) & 0xffffn)
      .toString(2)
      .padStart(16, '0')
  ).join(':');
  return {
    version: 6,
    detectedFormat,
    canonical: compressed,
    expanded,
    decimal: big.toString(10),
    hex: '0x' + hexNibbles.toUpperCase(),
    binary,
    reversePtr: hexNibbles.split('').reverse().join('.') + '.ip6.arpa',
    scope: classifyIpv6Scope(big)
  };
}

// ============================================================================
// cURL Tokenizer, Parser & Request Code Generators
// ============================================================================

export function tokenizeShellArgs(command: string): string[] {
  const normalized = command.replace(/\\\r?\n/g, ' ');
  const tokens: string[] = [];
  let current = '';
  let inToken = false;
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i];
    if (/\s/.test(ch)) {
      if (inToken) {
        tokens.push(current);
        current = '';
        inToken = false;
      }
      i++;
      continue;
    }

    inToken = true;

    // ANSI-C quoting $'...'
    if (ch === '$' && normalized[i + 1] === "'") {
      i += 2;
      while (i < normalized.length && normalized[i] !== "'") {
        if (normalized[i] === '\\' && i + 1 < normalized.length) {
          const esc = normalized[i + 1];
          if (esc === 'n') current += '\n';
          else if (esc === 'r') current += '\r';
          else if (esc === 't') current += '\t';
          else current += esc;
          i += 2;
        } else {
          current += normalized[i++];
        }
      }
      if (normalized[i] === "'") i++;
      continue;
    }

    if (ch === "'") {
      i++;
      while (i < normalized.length && normalized[i] !== "'") {
        current += normalized[i++];
      }
      if (normalized[i] === "'") i++;
      continue;
    }

    if (ch === '"') {
      i++;
      while (i < normalized.length && normalized[i] !== '"') {
        if (normalized[i] === '\\' && i + 1 < normalized.length) {
          const next = normalized[i + 1];
          if (next === '"' || next === '\\' || next === '$' || next === '`') {
            current += next;
            i += 2;
            continue;
          }
        }
        current += normalized[i++];
      }
      if (normalized[i] === '"') i++;
      continue;
    }

    if (ch === '\\' && i + 1 < normalized.length) {
      current += normalized[i + 1];
      i += 2;
      continue;
    }

    current += ch;
    i++;
  }

  if (inToken) tokens.push(current);
  return tokens;
}

export function parseCurlCommand(rawCmd: string): ParsedHttpRequest {
  const trimmed = rawCmd.trim();
  if (!trimmed) throw new Error('Paste a cURL command to parse.');

  const tokens = tokenizeShellArgs(trimmed);
  if (tokens.length === 0) throw new Error('Empty cURL command.');

  let idx = 0;
  if (/^curl(?:\.exe)?$/i.test(tokens[0])) {
    idx = 1;
  }

  let method = '';
  let url = '';
  const headers: Array<{ key: string; value: string }> = [];
  const dataParts: string[] = [];
  const urlEncodeParts: string[] = [];
  const formFields: Array<{ key: string; value: string }> = [];
  let basicAuth: { username: string; password: string } | undefined;
  let followRedirects = false;
  let insecure = false;
  let compressed = false;
  let forceGet = false;
  const warnings: string[] = [];

  const takeValue = (flag: string): string => {
    if (idx + 1 >= tokens.length) {
      throw new Error(`Missing value after cURL flag "${flag}".`);
    }
    return tokens[++idx];
  };

  for (; idx < tokens.length; idx++) {
    const tok = tokens[idx];

    if (tok === '-X' || tok === '--request') {
      method = takeValue(tok).toUpperCase();
    } else if (tok.startsWith('-X') && tok.length > 2) {
      method = tok.slice(2).toUpperCase();
    } else if (tok.startsWith('--request=')) {
      method = tok.slice('--request='.length).toUpperCase();
    } else if (tok === '-H' || tok === '--header') {
      const hdr = takeValue(tok);
      const colon = hdr.indexOf(':');
      if (colon !== -1) {
        headers.push({ key: hdr.slice(0, colon).trim(), value: hdr.slice(colon + 1).trim() });
      }
    } else if (tok.startsWith('--header=')) {
      const hdr = tok.slice('--header='.length);
      const colon = hdr.indexOf(':');
      if (colon !== -1) {
        headers.push({ key: hdr.slice(0, colon).trim(), value: hdr.slice(colon + 1).trim() });
      }
    } else if (
      tok === '-d' ||
      tok === '--data' ||
      tok === '--data-raw' ||
      tok === '--data-binary' ||
      tok === '--data-ascii'
    ) {
      dataParts.push(takeValue(tok));
    } else if (
      tok.startsWith('--data=') ||
      tok.startsWith('--data-raw=') ||
      tok.startsWith('--data-binary=')
    ) {
      dataParts.push(tok.slice(tok.indexOf('=') + 1));
    } else if (tok === '--data-urlencode') {
      urlEncodeParts.push(takeValue(tok));
    } else if (tok === '-F' || tok === '--form') {
      const field = takeValue(tok);
      const eq = field.indexOf('=');
      if (eq !== -1) {
        formFields.push({ key: field.slice(0, eq), value: field.slice(eq + 1) });
      } else {
        formFields.push({ key: field, value: '' });
      }
    } else if (tok === '-u' || tok === '--user') {
      const pair = takeValue(tok);
      const colon = pair.indexOf(':');
      if (colon !== -1) {
        basicAuth = { username: pair.slice(0, colon), password: pair.slice(colon + 1) };
      } else {
        basicAuth = { username: pair, password: '' };
      }
    } else if (tok === '-A' || tok === '--user-agent') {
      headers.push({ key: 'User-Agent', value: takeValue(tok) });
    } else if (tok === '-e' || tok === '--referer') {
      headers.push({ key: 'Referer', value: takeValue(tok) });
    } else if (tok === '-b' || tok === '--cookie') {
      headers.push({ key: 'Cookie', value: takeValue(tok) });
    } else if (tok === '--url') {
      url = takeValue(tok);
    } else if (tok.startsWith('--url=')) {
      url = tok.slice('--url='.length);
    } else if (tok === '-G' || tok === '--get') {
      forceGet = true;
    } else if (tok === '-I' || tok === '--head') {
      method = 'HEAD';
    } else if (tok === '-L' || tok === '--location') {
      followRedirects = true;
    } else if (tok === '-k' || tok === '--insecure') {
      insecure = true;
    } else if (tok === '--compressed') {
      compressed = true;
    } else if (tok === '-s' || tok === '--silent' || tok === '-S' || tok === '-v' || tok === '--verbose' || tok === '-i') {
      // Output/verbosity flags ignored cleanly
    } else if (tok.startsWith('-')) {
      // Flags that take an argument in common cURL usage
      if (['-o', '--output', '-m', '--max-time', '--connect-timeout', '-x', '--proxy', '--cacert'].includes(tok)) {
        idx++;
      }
      warnings.push(`Ignored flag ${tok}`);
    } else if (!url) {
      url = tok;
    }
  }

  if (!url) {
    throw new Error('No URL found in cURL command.');
  }
  if (!/^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(url)) {
    url = 'https://' + url;
  }

  // Encode --data-urlencode entries
  for (const part of urlEncodeParts) {
    const eq = part.indexOf('=');
    if (eq !== -1) {
      dataParts.push(`${encodeURIComponent(part.slice(0, eq))}=${encodeURIComponent(part.slice(eq + 1))}`);
    } else {
      dataParts.push(encodeURIComponent(part));
    }
  }

  let body = dataParts.join('&');
  if (forceGet && body) {
    const sep = url.includes('?') ? '&' : '?';
    url = `${url}${sep}${body}`;
    body = '';
  }

  if (!method) {
    method = forceGet ? 'GET' : body || formFields.length > 0 ? 'POST' : 'GET';
  }

  // Extract queryParams from URL
  const queryParams: Array<{ key: string; value: string }> = [];
  let cleanBaseUrl = url;
  try {
    const parsedUrl = new URL(url);
    parsedUrl.searchParams.forEach((value, key) => {
      queryParams.push({ key, value });
    });
    cleanBaseUrl = `${parsedUrl.origin}${parsedUrl.pathname}${parsedUrl.hash}`;
  } catch {
    // Keep raw url if URL constructor fails
  }

  const contentTypeHdr = headers.find((h) => h.key.toLowerCase() === 'content-type')?.value.toLowerCase() ?? '';
  let bodyType: ParsedHttpRequest['bodyType'] = 'none';
  if (formFields.length > 0) {
    bodyType = 'multipart';
  } else if (body) {
    if (contentTypeHdr.includes('application/json') || (/^\s*[\[{]/.test(body) && isValidJson(body))) {
      bodyType = 'json';
    } else if (contentTypeHdr.includes('application/x-www-form-urlencoded')) {
      bodyType = 'form-urlencoded';
    } else {
      bodyType = 'raw';
    }
  }

  return {
    method,
    url: queryParams.length > 0 ? cleanBaseUrl : url,
    headers,
    queryParams,
    body,
    bodyType,
    formFields,
    basicAuth,
    followRedirects,
    insecure,
    compressed,
    warnings
  };
}

function isValidJson(s: string): boolean {
  try {
    JSON.parse(s);
    return true;
  } catch {
    return false;
  }
}

function buildResolvedUrl(url: string, queryParams: Array<{ key: string; value: string }>): string {
  const active = queryParams.filter((p) => p.key.trim().length > 0);
  if (active.length === 0) return url;
  try {
    const u = new URL(url);
    for (const p of active) {
      u.searchParams.append(p.key, p.value);
    }
    return u.toString();
  } catch {
    const qs = active.map((p) => `${encodeURIComponent(p.key)}=${encodeURIComponent(p.value)}`).join('&');
    return `${url}${url.includes('?') ? '&' : '?'}${qs}`;
  }
}

function effectiveHeaders(req: ParsedHttpRequest): Array<{ key: string; value: string }> {
  const list = req.headers.filter((h) => h.key.trim().length > 0);
  if (req.basicAuth && !list.some((h) => h.key.toLowerCase() === 'authorization')) {
    const token =
      typeof btoa === 'function'
        ? btoa(`${req.basicAuth.username}:${req.basicAuth.password}`)
        : Buffer.from(`${req.basicAuth.username}:${req.basicAuth.password}`, 'utf8').toString('base64');
    list.push({ key: 'Authorization', value: `Basic ${token}` });
  }
  return list;
}

export function generateCurlSnippet(req: ParsedHttpRequest, options?: { multiline?: boolean }): string {
  const multiline = options?.multiline ?? true;
  const fullUrl = buildResolvedUrl(req.url, req.queryParams);
  const parts: string[] = [`curl -X ${req.method} ${shellQuote(fullUrl)}`];
  for (const h of effectiveHeaders(req)) {
    parts.push(`-H ${shellQuote(`${h.key}: ${h.value}`)}`);
  }
  if (req.formFields.length > 0) {
    for (const f of req.formFields) {
      parts.push(`-F ${shellQuote(`${f.key}=${f.value}`)}`);
    }
  } else if (req.body && !['GET', 'HEAD'].includes(req.method)) {
    parts.push(`-d ${shellQuote(req.body)}`);
  }
  if (req.followRedirects) parts.push('-L');
  if (req.insecure) parts.push('-k');
  if (req.compressed) parts.push('--compressed');

  return multiline ? parts.join(' \\\n  ') : parts.join(' ');
}

function shellQuote(val: string): string {
  if (!/[\s'"\\$`!*?()[\]{};|&<>]/.test(val) && val.length > 0) {
    return `'${val}'`;
  }
  return `'${val.replace(/'/g, `'\\''`)}'`;
}

export function generateFetchSnippet(req: ParsedHttpRequest, options?: { typescript?: boolean }): string {
  const fullUrl = buildResolvedUrl(req.url, req.queryParams);
  const headers = effectiveHeaders(req);
  const lines: string[] = [];
  const hasBody = !['GET', 'HEAD'].includes(req.method) && (req.body.trim().length > 0 || req.formFields.length > 0);

  if (req.formFields.length > 0) {
    lines.push('const formData = new FormData();');
    for (const f of req.formFields) {
      lines.push(`formData.append(${JSON.stringify(f.key)}, ${JSON.stringify(f.value)});`);
    }
    lines.push('');
  }

  const optLines: string[] = [`  method: ${JSON.stringify(req.method)}`];
  if (headers.length > 0) {
    optLines.push('  headers: {');
    for (const h of headers) {
      optLines.push(`    ${JSON.stringify(h.key)}: ${JSON.stringify(h.value)},`);
    }
    optLines.push('  }');
  }
  if (hasBody) {
    if (req.formFields.length > 0) {
      optLines.push('  body: formData');
    } else if (req.bodyType === 'json' && isValidJson(req.body)) {
      optLines.push(`  body: JSON.stringify(${JSON.stringify(JSON.parse(req.body), null, 2).replace(/\n/g, '\n  ')})`);
    } else {
      optLines.push(`  body: ${JSON.stringify(req.body)}`);
    }
  }
  if (req.followRedirects) {
    optLines.push("  redirect: 'follow'");
  }

  lines.push(`const response = await fetch(${JSON.stringify(fullUrl)}, {`);
  lines.push(optLines.join(',\n'));
  lines.push('});');
  lines.push('');
  lines.push('if (!response.ok) {');
  lines.push('  throw new Error(`HTTP ${response.status}: ${response.statusText}`);');
  lines.push('}');
  lines.push(
    options?.typescript
      ? 'const data: unknown = await response.json();'
      : 'const data = await response.json();'
  );
  lines.push('console.log(data);');
  return lines.join('\n');
}

export function generateAxiosSnippet(req: ParsedHttpRequest, options?: { typescript?: boolean }): string {
  const headers = effectiveHeaders(req);
  const params = req.queryParams.filter((p) => p.key.trim().length > 0);
  const hasBody = !['GET', 'HEAD'].includes(req.method) && (req.body.trim().length > 0 || req.formFields.length > 0);

  const lines: string[] = ["import axios from 'axios';", ''];
  const configLines: string[] = [
    `  method: ${JSON.stringify(req.method.toLowerCase())}`,
    `  url: ${JSON.stringify(req.url)}`
  ];

  if (params.length > 0) {
    configLines.push('  params: {');
    for (const p of params) {
      configLines.push(`    ${JSON.stringify(p.key)}: ${JSON.stringify(p.value)},`);
    }
    configLines.push('  }');
  }

  if (headers.length > 0) {
    configLines.push('  headers: {');
    for (const h of headers) {
      configLines.push(`    ${JSON.stringify(h.key)}: ${JSON.stringify(h.value)},`);
    }
    configLines.push('  }');
  }

  if (req.basicAuth) {
    configLines.push(
      `  auth: { username: ${JSON.stringify(req.basicAuth.username)}, password: ${JSON.stringify(req.basicAuth.password)} }`
    );
  }

  if (hasBody) {
    if (req.formFields.length > 0) {
      configLines.push('  data: {');
      for (const f of req.formFields) {
        configLines.push(`    ${JSON.stringify(f.key)}: ${JSON.stringify(f.value)},`);
      }
      configLines.push('  }');
    } else if (req.bodyType === 'json' && isValidJson(req.body)) {
      configLines.push(`  data: ${JSON.stringify(JSON.parse(req.body), null, 2).replace(/\n/g, '\n  ')}`);
    } else {
      configLines.push(`  data: ${JSON.stringify(req.body)}`);
    }
  }

  const generic = options?.typescript ? '<unknown>' : '';
  lines.push(`const { data } = await axios.request${generic}({`);
  lines.push(configLines.join(',\n'));
  lines.push('});');
  lines.push('console.log(data);');
  return lines.join('\n');
}

export function generateHttpieSnippet(req: ParsedHttpRequest): string {
  const parts: string[] = ['http'];
  if (req.followRedirects) parts.push('--follow');
  if (req.insecure) parts.push('--verify=no');
  if (req.formFields.length > 0 || req.bodyType === 'form-urlencoded') parts.push('--form');
  if (req.basicAuth) {
    parts.push(`--auth ${shellQuote(`${req.basicAuth.username}:${req.basicAuth.password}`)}`);
  }

  parts.push(req.method.toUpperCase());
  parts.push(shellQuote(req.url));

  for (const p of req.queryParams.filter((q) => q.key.trim().length > 0)) {
    parts.push(shellQuote(`${p.key}==${p.value}`));
  }

  for (const h of req.headers.filter((hdr) => hdr.key.trim().length > 0)) {
    parts.push(shellQuote(`${h.key}:${h.value}`));
  }

  if (req.formFields.length > 0) {
    for (const f of req.formFields) {
      parts.push(shellQuote(`${f.key}=${f.value}`));
    }
  } else if (req.body && !['GET', 'HEAD'].includes(req.method)) {
    if (req.bodyType === 'json' && isValidJson(req.body)) {
      const parsed = JSON.parse(req.body) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === 'string') {
            parts.push(shellQuote(`${k}=${v}`));
          } else {
            parts.push(shellQuote(`${k}:=${JSON.stringify(v)}`));
          }
        }
      } else {
        return `echo ${shellQuote(req.body)} | ${parts.join(' ')}`;
      }
    } else {
      return `echo ${shellQuote(req.body)} | ${parts.join(' ')}`;
    }
  }

  return parts.join(' \\\n  ');
}

export function convertCurlToTargets(rawCurl: string): {
  parsed: ParsedHttpRequest;
  fetch: string;
  axios: string;
  httpie: string;
} {
  const parsed = parseCurlCommand(rawCurl);
  return {
    parsed,
    fetch: generateFetchSnippet(parsed, { typescript: false }),
    axios: generateAxiosSnippet(parsed, { typescript: false }),
    httpie: generateHttpieSnippet(parsed)
  };
}

// ============================================================================
// URL, Query String, UTM & GitHub URL Parsers / Cleaners
// ============================================================================

export function parseUrlDetails(rawUrl: string): ParsedUrlResult {
  const s = rawUrl.trim();
  if (!s) throw new Error('Enter a URL to inspect.');
  const withScheme = /^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(s) ? s : `https://${s}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    throw new Error(`Invalid URL "${rawUrl}".`);
  }

  const queryParams: Array<{ key: string; value: string }> = [];
  u.searchParams.forEach((value, key) => {
    queryParams.push({ key, value });
  });

  const hostname = u.hostname;
  const isIpHost = /^(\d{1,3}\.){3}\d{1,3}$/.test(hostname) || hostname.startsWith('[');
  const hostParts = hostname.split('.').filter(Boolean);
  const tld = !isIpHost && hostParts.length >= 2 ? hostParts[hostParts.length - 1] : '';

  return {
    href: u.href,
    protocol: u.protocol.replace(/:$/, ''),
    username: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    origin: u.origin,
    host: u.host,
    hostname,
    port: u.port,
    pathname: u.pathname,
    segments: u.pathname.split('/').filter(Boolean).map((seg) => {
      try {
        return decodeURIComponent(seg);
      } catch {
        return seg;
      }
    }),
    search: u.search,
    queryParams,
    hash: u.hash,
    tld,
    isIpHost
  };
}

export const TRACKING_QUERY_PARAMS = new Set<string>([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'utm_source_platform',
  'utm_creative_format',
  'utm_marketing_tactic',
  'fbclid',
  'gclid',
  'gbraid',
  'wbraid',
  'dclid',
  'msclkid',
  'twclid',
  'ttclid',
  'yclid',
  'igshid',
  'mc_cid',
  'mc_eid',
  '_ga',
  '_gl',
  '_hsenc',
  '_hsmi',
  'hsCtaTracking',
  'mkt_tok',
  'vero_id',
  'oly_anon_id',
  'oly_enc_id',
  'ref_src',
  'ref_url',
  'si'
]);

export const UTM_PARAMS = new Set<string>([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'utm_source_platform',
  'utm_creative_format',
  'utm_marketing_tactic'
]);

export interface UrlCleanOptions {
  mode: 'all-tracking' | 'utm-only';
  customParams?: string[];
  stripTrailingSlash?: boolean;
  stripHash?: boolean;
  sortParams?: boolean;
}

export function cleanSingleUrl(rawUrl: string, opts: UrlCleanOptions): UrlCleanItem {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { original: rawUrl, cleaned: '', removedParams: [], changed: false, error: 'Empty URL' };
  }
  const hasScheme = /^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(trimmed);
  const normalizedInput = hasScheme ? trimmed : `https://${trimmed}`;

  let u: URL;
  try {
    u = new URL(normalizedInput);
  } catch {
    return { original: trimmed, cleaned: trimmed, removedParams: [], changed: false, error: 'Invalid URL' };
  }

  const customSet = new Set((opts.customParams ?? []).map((p) => p.trim().toLowerCase()).filter(Boolean));
  const blockSet = opts.mode === 'utm-only' ? UTM_PARAMS : TRACKING_QUERY_PARAMS;

  const kept: Array<[string, string]> = [];
  const removedParams: Array<{ key: string; value: string }> = [];

  u.searchParams.forEach((value, key) => {
    const lower = key.toLowerCase();
    const isUtmPrefix = lower.startsWith('utm_');
    const shouldDrop =
      opts.mode === 'utm-only'
        ? isUtmPrefix || blockSet.has(lower) || customSet.has(lower)
        : isUtmPrefix || blockSet.has(lower) || customSet.has(lower);
    if (shouldDrop) {
      removedParams.push({ key, value });
    } else {
      kept.push([key, value]);
    }
  });

  if (opts.sortParams) {
    kept.sort((a, b) => a[0].localeCompare(b[0]));
  }

  const nextParams = new URLSearchParams();
  for (const [k, v] of kept) {
    nextParams.append(k, v);
  }
  u.search = nextParams.toString() ? `?${nextParams.toString()}` : '';

  if (opts.stripHash || u.hash === '#') {
    u.hash = '';
  }

  if (opts.stripTrailingSlash && u.pathname.length > 1 && u.pathname.endsWith('/')) {
    u.pathname = u.pathname.replace(/\/+$/, '');
  }

  const cleaned = u.toString();
  return {
    original: trimmed,
    cleaned,
    removedParams,
    changed: cleaned !== trimmed
  };
}

export function cleanUrlBatch(input: string, opts: UrlCleanOptions): UrlCleanItem[] {
  const lines = input
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.map((line) => cleanSingleUrl(line, opts));
}

export interface UtmParamsInput {
  baseUrl: string;
  source: string;
  medium: string;
  campaign: string;
  term?: string;
  content?: string;
  id?: string;
  fragment?: string;
  lowercaseValues?: boolean;
}

export function buildUtmUrl(input: UtmParamsInput): { url: string; warnings: string[] } {
  const rawBase = input.baseUrl.trim();
  if (!rawBase) throw new Error('Base URL is required.');
  const withScheme = /^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(rawBase) ? rawBase : `https://${rawBase}`;

  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    throw new Error(`Invalid Base URL "${input.baseUrl}".`);
  }

  const warnings: string[] = [];
  if (!input.source.trim()) warnings.push('utm_source is recommended for campaign attribution.');
  if (!input.medium.trim()) warnings.push('utm_medium is recommended for channel grouping.');
  if (!input.campaign.trim()) warnings.push('utm_campaign is recommended to identify the campaign.');

  const norm = (v?: string) => {
    const t = (v ?? '').trim();
    return input.lowercaseValues ? t.toLowerCase() : t;
  };

  const fields: Array<[string, string]> = [
    ['utm_source', norm(input.source)],
    ['utm_medium', norm(input.medium)],
    ['utm_campaign', norm(input.campaign)],
    ['utm_term', norm(input.term)],
    ['utm_content', norm(input.content)],
    ['utm_id', norm(input.id)]
  ];

  for (const [k, v] of fields) {
    if (v) {
      u.searchParams.set(k, v);
    } else {
      u.searchParams.delete(k);
    }
  }

  if (input.fragment?.trim()) {
    u.hash = input.fragment.trim().replace(/^#/, '');
  }

  return { url: u.toString(), warnings };
}

export interface ParsedQueryResult {
  rawQuery: string;
  baseUrl: string;
  entries: Array<{ key: string; value: string; rawKey: string; rawValue: string }>;
  grouped: Record<string, string | string[]>;
  nested: Record<string, unknown>;
}

export function parseQueryString(input: string): ParsedQueryResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { rawQuery: '', baseUrl: '', entries: [], grouped: {}, nested: {} };
  }

  let baseUrl = '';
  let rawQuery = trimmed;

  if (/^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(trimmed)) {
    const qIdx = trimmed.indexOf('?');
    const hashIdx = trimmed.indexOf('#');
    if (qIdx !== -1) {
      baseUrl = trimmed.slice(0, qIdx);
      rawQuery = hashIdx > qIdx ? trimmed.slice(qIdx + 1, hashIdx) : trimmed.slice(qIdx + 1);
    } else {
      baseUrl = trimmed;
      rawQuery = '';
    }
  } else {
    if (rawQuery.includes('?')) {
      const qIdx = rawQuery.indexOf('?');
      baseUrl = rawQuery.slice(0, qIdx);
      rawQuery = rawQuery.slice(qIdx + 1);
    }
    const hashIdx = rawQuery.indexOf('#');
    if (hashIdx !== -1) {
      rawQuery = rawQuery.slice(0, hashIdx);
    }
  }

  rawQuery = rawQuery.replace(/^\?/, '');
  if (!rawQuery) {
    return { rawQuery: '', baseUrl, entries: [], grouped: {}, nested: {} };
  }

  const pairs = rawQuery.split('&').filter((p) => p.length > 0);
  const entries: ParsedQueryResult['entries'] = [];
  const grouped: Record<string, string | string[]> = {};
  const nested: Record<string, unknown> = {};

  const safeDecode = (s: string) => {
    try {
      return decodeURIComponent(s.replace(/\+/g, ' '));
    } catch {
      return s;
    }
  };

  for (const pair of pairs) {
    const eq = pair.indexOf('=');
    const rawKey = eq === -1 ? pair : pair.slice(0, eq);
    const rawValue = eq === -1 ? '' : pair.slice(eq + 1);
    const key = safeDecode(rawKey);
    const value = safeDecode(rawValue);
    entries.push({ key, value, rawKey, rawValue });

    if (key in grouped) {
      const cur = grouped[key];
      grouped[key] = Array.isArray(cur) ? [...cur, value] : [cur, value];
    } else {
      grouped[key] = value;
    }

    assignBracketPath(nested, key, value);
  }

  return { rawQuery, baseUrl, entries, grouped, nested };
}

function assignBracketPath(target: Record<string, unknown>, rawKey: string, value: string): void {
  const cleanMatch = rawKey.match(/^([^[\]]+)((?:\[[^[\]]*\])*)$/);
  if (!cleanMatch) {
    target[rawKey] = value;
    return;
  }
  const root = cleanMatch[1];
  if (root === '__proto__' || root === 'constructor' || root === 'prototype') return;

  const brackets = Array.from(cleanMatch[2].matchAll(/\[([^[\]]*)\]/g)).map((m) => m[1]);
  if (brackets.length === 0) {
    const existing = target[root];
    if (existing !== undefined) {
      target[root] = Array.isArray(existing) ? [...existing, value] : [existing, value];
    } else {
      target[root] = value;
    }
    return;
  }

  if (!(root in target) || typeof target[root] !== 'object' || target[root] === null) {
    target[root] = brackets[0] === '' || /^\d+$/.test(brackets[0]) ? [] : {};
  }

  let curr: unknown = target[root];
  for (let i = 0; i < brackets.length; i++) {
    const seg = brackets[i];
    if (seg === '__proto__' || seg === 'constructor' || seg === 'prototype') return;
    const isLast = i === brackets.length - 1;

    if (Array.isArray(curr)) {
      if (isLast) {
        if (seg === '') {
          curr.push(value);
        } else {
          curr[Number(seg)] = value;
        }
      } else {
        const idx = seg === '' ? curr.length : Number(seg);
        if (curr[idx] === undefined || typeof curr[idx] !== 'object') {
          curr[idx] = brackets[i + 1] === '' || /^\d+$/.test(brackets[i + 1]) ? [] : {};
        }
        curr = curr[idx];
      }
    } else if (curr && typeof curr === 'object') {
      const rec = curr as Record<string, unknown>;
      if (isLast) {
        rec[seg] = value;
      } else {
        if (rec[seg] === undefined || typeof rec[seg] !== 'object') {
          rec[seg] = brackets[i + 1] === '' || /^\d+$/.test(brackets[i + 1]) ? [] : {};
        }
        curr = rec[seg];
      }
    }
  }
}

export interface QueryBuildOptions {
  baseUrl?: string;
  sortKeys?: boolean;
  skipEmpty?: boolean;
  plusForSpaces?: boolean;
  includeLeadingQuestion?: boolean;
}

export function buildQueryString(
  rows: Array<{ key: string; value: string }>,
  options?: QueryBuildOptions
): string {
  let active = rows.filter((r) => r.key.trim().length > 0);
  if (options?.skipEmpty) {
    active = active.filter((r) => r.value.length > 0);
  }
  if (options?.sortKeys) {
    active = [...active].sort((a, b) => a.key.localeCompare(b.key));
  }

  const enc = (v: string) => {
    const s = encodeURIComponent(v);
    return options?.plusForSpaces ? s.replace(/%20/g, '+') : s;
  };

  const qs = active.map((r) => `${enc(r.key.trim())}=${enc(r.value)}`).join('&');
  const base = options?.baseUrl?.trim() ?? '';

  if (base) {
    const hashIdx = base.indexOf('#');
    const cleanBase = hashIdx === -1 ? base : base.slice(0, hashIdx);
    const hash = hashIdx === -1 ? '' : base.slice(hashIdx);
    if (!qs) return base;
    const sep = cleanBase.includes('?') ? (cleanBase.endsWith('?') || cleanBase.endsWith('&') ? '' : '&') : '?';
    return `${cleanBase}${sep}${qs}${hash}`;
  }

  if (!qs) return '';
  return options?.includeLeadingQuestion ? `?${qs}` : qs;
}

export function parseGitHubUrl(raw: string): ParsedGitHubUrl {
  const s = raw.trim();
  if (!s) throw new Error('Enter a GitHub web, raw, gist, or SSH URL.');

  // Handle git@github.com:owner/repo.git
  const sshMatch = s.match(/^git@github\.com:([^/]+)\/([^/\s]+?)(?:\.git)?$/i);
  if (sshMatch) {
    const owner = sshMatch[1];
    const repo = sshMatch[2];
    return {
      kind: 'repo',
      owner,
      repo,
      httpsCloneUrl: `https://github.com/${owner}/${repo}.git`,
      sshCloneUrl: `git@github.com:${owner}/${repo}.git`,
      apiUrl: `https://api.github.com/repos/${owner}/${repo}`,
      ghCliCommand: `gh repo clone ${owner}/${repo}`,
      canonicalWebUrl: `https://github.com/${owner}/${repo}`
    };
  }

  const withScheme = /^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(s) ? s : `https://${s}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    throw new Error(`Invalid GitHub URL "${raw}".`);
  }

  const host = u.hostname.toLowerCase();
  const segments = u.pathname.split('/').filter(Boolean);

  if (host === 'raw.githubusercontent.com') {
    if (segments.length < 4) throw new Error('Invalid raw.githubusercontent.com URL.');
    const [owner, repo, ref, ...rest] = segments;
    const path = rest.join('/');
    return {
      kind: 'raw',
      owner,
      repo,
      ref,
      path,
      httpsCloneUrl: `https://github.com/${owner}/${repo}.git`,
      sshCloneUrl: `git@github.com:${owner}/${repo}.git`,
      rawFileUrl: u.toString(),
      apiUrl: `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${encodeURIComponent(ref)}`,
      ghCliCommand: `gh repo clone ${owner}/${repo}`,
      canonicalWebUrl: `https://github.com/${owner}/${repo}/blob/${ref}/${path}`
    };
  }

  if (host === 'gist.github.com') {
    if (segments.length === 0) throw new Error('Invalid gist.github.com URL.');
    const owner = segments.length >= 2 ? segments[0] : '';
    const gistId = segments.length >= 2 ? segments[1] : segments[0];
    return {
      kind: 'gist',
      owner,
      repo: gistId,
      gistId,
      httpsCloneUrl: `https://gist.github.com/${gistId}.git`,
      sshCloneUrl: `git@gist.github.com:${gistId}.git`,
      apiUrl: `https://api.github.com/gists/${gistId}`,
      ghCliCommand: `gh gist view ${gistId}`,
      canonicalWebUrl: u.toString()
    };
  }

  if (host !== 'github.com' && host !== 'www.github.com') {
    throw new Error(`Host "${u.hostname}" is not a recognized GitHub domain.`);
  }

  if (segments.length === 0) throw new Error('GitHub URL does not contain an owner or repository.');
  const owner = segments[0];
  if (segments.length === 1) {
    return {
      kind: 'profile',
      owner,
      repo: '',
      apiUrl: `https://api.github.com/users/${owner}`,
      canonicalWebUrl: `https://github.com/${owner}`
    };
  }

  const repo = segments[1].replace(/\.git$/i, '');
  const baseHttps = `https://github.com/${owner}/${repo}.git`;
  const baseSsh = `git@github.com:${owner}/${repo}.git`;
  const baseWeb = `https://github.com/${owner}/${repo}`;
  const baseApi = `https://api.github.com/repos/${owner}/${repo}`;
  const action = segments[2];
  const rest = segments.slice(3);
  const lineRange = u.hash ? u.hash.replace(/^#/, '') : undefined;

  if (!action) {
    return {
      kind: 'repo',
      owner,
      repo,
      httpsCloneUrl: baseHttps,
      sshCloneUrl: baseSsh,
      apiUrl: baseApi,
      ghCliCommand: `gh repo clone ${owner}/${repo}`,
      canonicalWebUrl: baseWeb
    };
  }

  if (action === 'blob' && rest.length >= 1) {
    const [ref, ...fileParts] = rest;
    const path = fileParts.join('/');
    return {
      kind: 'blob',
      owner,
      repo,
      ref,
      path,
      lineRange,
      httpsCloneUrl: baseHttps,
      sshCloneUrl: baseSsh,
      rawFileUrl: path ? `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${path}` : undefined,
      apiUrl: path ? `${baseApi}/contents/${path}?ref=${encodeURIComponent(ref)}` : baseApi,
      ghCliCommand: `gh repo clone ${owner}/${repo}`,
      canonicalWebUrl: u.toString()
    };
  }

  if (action === 'tree' && rest.length >= 1) {
    const [ref, ...dirParts] = rest;
    const path = dirParts.join('/');
    return {
      kind: 'tree',
      owner,
      repo,
      ref,
      path: path || '/',
      httpsCloneUrl: baseHttps,
      sshCloneUrl: baseSsh,
      apiUrl: `${baseApi}/contents/${path}?ref=${encodeURIComponent(ref)}`,
      ghCliCommand: `gh repo clone ${owner}/${repo} -- --branch ${ref}`,
      canonicalWebUrl: u.toString()
    };
  }

  if (action === 'pull') {
    const num = rest[0];
    if (num && /^\d+$/.test(num)) {
      return {
        kind: 'pull',
        owner,
        repo,
        number: num,
        httpsCloneUrl: baseHttps,
        sshCloneUrl: baseSsh,
        apiUrl: `${baseApi}/pulls/${num}`,
        ghCliCommand: `gh pr checkout ${num} -R ${owner}/${repo}`,
        canonicalWebUrl: `${baseWeb}/pull/${num}`
      };
    }
    return {
      kind: 'pulls-list',
      owner,
      repo,
      httpsCloneUrl: baseHttps,
      sshCloneUrl: baseSsh,
      apiUrl: `${baseApi}/pulls`,
      ghCliCommand: `gh pr list -R ${owner}/${repo}`,
      canonicalWebUrl: `${baseWeb}/pulls`
    };
  }

  if (action === 'issues') {
    const num = rest[0];
    if (num && /^\d+$/.test(num)) {
      return {
        kind: 'issue',
        owner,
        repo,
        number: num,
        httpsCloneUrl: baseHttps,
        sshCloneUrl: baseSsh,
        apiUrl: `${baseApi}/issues/${num}`,
        ghCliCommand: `gh issue view ${num} -R ${owner}/${repo}`,
        canonicalWebUrl: `${baseWeb}/issues/${num}`
      };
    }
    return {
      kind: 'issues-list',
      owner,
      repo,
      httpsCloneUrl: baseHttps,
      sshCloneUrl: baseSsh,
      apiUrl: `${baseApi}/issues`,
      ghCliCommand: `gh issue list -R ${owner}/${repo}`,
      canonicalWebUrl: `${baseWeb}/issues`
    };
  }

  if (action === 'commit' && rest[0]) {
    const sha = rest[0];
    return {
      kind: 'commit',
      owner,
      repo,
      sha,
      httpsCloneUrl: baseHttps,
      sshCloneUrl: baseSsh,
      apiUrl: `${baseApi}/commits/${sha}`,
      ghCliCommand: `gh api repos/${owner}/${repo}/commits/${sha}`,
      canonicalWebUrl: `${baseWeb}/commit/${sha}`
    };
  }

  if (action === 'releases') {
    const tag = rest[0] === 'tag' ? rest[1] : undefined;
    return {
      kind: tag ? 'release' : 'releases',
      owner,
      repo,
      ref: tag,
      httpsCloneUrl: baseHttps,
      sshCloneUrl: baseSsh,
      apiUrl: tag ? `${baseApi}/releases/tags/${encodeURIComponent(tag)}` : `${baseApi}/releases`,
      ghCliCommand: tag ? `gh release view ${tag} -R ${owner}/${repo}` : `gh release list -R ${owner}/${repo}`,
      canonicalWebUrl: u.toString()
    };
  }

  if (action === 'actions') {
    return {
      kind: 'actions',
      owner,
      repo,
      httpsCloneUrl: baseHttps,
      sshCloneUrl: baseSsh,
      apiUrl: `${baseApi}/actions/runs`,
      ghCliCommand: `gh run list -R ${owner}/${repo}`,
      canonicalWebUrl: u.toString()
    };
  }

  return {
    kind: 'other',
    owner,
    repo,
    path: [action, ...rest].join('/'),
    httpsCloneUrl: baseHttps,
    sshCloneUrl: baseSsh,
    apiUrl: baseApi,
    ghCliCommand: `gh repo view ${owner}/${repo}`,
    canonicalWebUrl: u.toString()
  };
}

// ============================================================================
// Reference Tables: HTTP Status Codes, HTTP Headers, MIME Types
// ============================================================================

export const HTTP_STATUS_ENTRIES: readonly HttpStatusEntry[] = [
  { code: 100, phrase: 'Continue', category: '1xx', categoryName: 'Informational', summary: 'Initial part of request received; client should proceed sending the body.', cacheable: false, retryable: true, spec: 'RFC 9110' },
  { code: 101, phrase: 'Switching Protocols', category: '1xx', categoryName: 'Informational', summary: 'Server agrees to switch application protocols (e.g. HTTP/1.1 to WebSocket).', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 102, phrase: 'Processing', category: '1xx', categoryName: 'Informational', summary: 'Server accepted the WebDAV request and is still processing it.', cacheable: false, retryable: false, spec: 'RFC 2518' },
  { code: 103, phrase: 'Early Hints', category: '1xx', categoryName: 'Informational', summary: 'Allows preloading Link resources before the final response arrives.', cacheable: false, retryable: true, spec: 'RFC 8297' },
  { code: 200, phrase: 'OK', category: '2xx', categoryName: 'Success', summary: 'Standard success response for GET, POST, PUT, or DELETE operations.', cacheable: true, retryable: false, spec: 'RFC 9110' },
  { code: 201, phrase: 'Created', category: '2xx', categoryName: 'Success', summary: 'Request succeeded and created a new resource, typically referenced in Location.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 202, phrase: 'Accepted', category: '2xx', categoryName: 'Success', summary: 'Request accepted for asynchronous background processing.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 203, phrase: 'Non-Authoritative Information', category: '2xx', categoryName: 'Success', summary: 'Payload was modified by a transforming proxy from the origin response.', cacheable: true, retryable: false, spec: 'RFC 9110' },
  { code: 204, phrase: 'No Content', category: '2xx', categoryName: 'Success', summary: 'Succeeded with intentionally empty response body (common for DELETE/PUT).', cacheable: true, retryable: false, spec: 'RFC 9110' },
  { code: 205, phrase: 'Reset Content', category: '2xx', categoryName: 'Success', summary: 'Instructs the client to reset the document view or form inputs.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 206, phrase: 'Partial Content', category: '2xx', categoryName: 'Success', summary: 'Delivers a byte range requested via Range header for resumable downloads or streaming.', cacheable: true, retryable: false, spec: 'RFC 9110' },
  { code: 207, phrase: 'Multi-Status', category: '2xx', categoryName: 'Success', summary: 'Conveys status for multiple independent sub-operations in WebDAV.', cacheable: false, retryable: false, spec: 'RFC 4918' },
  { code: 300, phrase: 'Multiple Choices', category: '3xx', categoryName: 'Redirection', summary: 'Multiple representations exist; client or user agent can select one.', cacheable: true, retryable: false, spec: 'RFC 9110' },
  { code: 301, phrase: 'Moved Permanently', category: '3xx', categoryName: 'Redirection', summary: 'Resource permanently moved to Location URI; search engines update links.', cacheable: true, retryable: false, spec: 'RFC 9110' },
  { code: 302, phrase: 'Found', category: '3xx', categoryName: 'Redirection', summary: 'Temporary redirect; browsers historically convert POST to GET.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 303, phrase: 'See Other', category: '3xx', categoryName: 'Redirection', summary: 'Redirects after POST/PUT to fetch the result via GET at Location.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 304, phrase: 'Not Modified', category: '3xx', categoryName: 'Redirection', summary: 'Cached resource matches ETag or Last-Modified; body is omitted.', cacheable: true, retryable: false, spec: 'RFC 9110' },
  { code: 307, phrase: 'Temporary Redirect', category: '3xx', categoryName: 'Redirection', summary: 'Temporary redirect preserving the original HTTP method and body.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 308, phrase: 'Permanent Redirect', category: '3xx', categoryName: 'Redirection', summary: 'Permanent redirect preserving the original HTTP method and body.', cacheable: true, retryable: false, spec: 'RFC 9110' },
  { code: 400, phrase: 'Bad Request', category: '4xx', categoryName: 'Client Error', summary: 'Malformed syntax, invalid JSON, or validation error in client request.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 401, phrase: 'Unauthorized', category: '4xx', categoryName: 'Client Error', summary: 'Authentication required or bearer/basic credentials invalid.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 402, phrase: 'Payment Required', category: '4xx', categoryName: 'Client Error', summary: 'Reserved for billing, quota exhaustion, or paywall gates.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 403, phrase: 'Forbidden', category: '4xx', categoryName: 'Client Error', summary: 'Client identity is known but lacks permission for the target resource.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 404, phrase: 'Not Found', category: '4xx', categoryName: 'Client Error', summary: 'Target URI does not exist or is intentionally hidden from unauthorized callers.', cacheable: true, retryable: false, spec: 'RFC 9110' },
  { code: 405, phrase: 'Method Not Allowed', category: '4xx', categoryName: 'Client Error', summary: 'Endpoint exists but rejects the HTTP method; see Allow response header.', cacheable: true, retryable: false, spec: 'RFC 9110' },
  { code: 406, phrase: 'Not Acceptable', category: '4xx', categoryName: 'Client Error', summary: 'Server cannot produce content matching Accept negotiation headers.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 407, phrase: 'Proxy Authentication Required', category: '4xx', categoryName: 'Client Error', summary: 'Client must authenticate with an intermediary proxy first.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 408, phrase: 'Request Timeout', category: '4xx', categoryName: 'Client Error', summary: 'Client took too long to finish transmitting the request.', cacheable: false, retryable: true, spec: 'RFC 9110' },
  { code: 409, phrase: 'Conflict', category: '4xx', categoryName: 'Client Error', summary: 'State conflict such as concurrent edit version mismatch or duplicate key.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 410, phrase: 'Gone', category: '4xx', categoryName: 'Client Error', summary: 'Resource was permanently removed with no forwarding address.', cacheable: true, retryable: false, spec: 'RFC 9110' },
  { code: 411, phrase: 'Length Required', category: '4xx', categoryName: 'Client Error', summary: 'Server requires an explicit Content-Length header.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 412, phrase: 'Precondition Failed', category: '4xx', categoryName: 'Client Error', summary: 'Conditional header such as If-Match evaluated to false.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 413, phrase: 'Content Too Large', category: '4xx', categoryName: 'Client Error', summary: 'Request body exceeds server upload or payload limits.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 414, phrase: 'URI Too Long', category: '4xx', categoryName: 'Client Error', summary: 'Request URL or query string exceeds server length cap.', cacheable: true, retryable: false, spec: 'RFC 9110' },
  { code: 415, phrase: 'Unsupported Media Type', category: '4xx', categoryName: 'Client Error', summary: 'Payload Content-Type or Content-Encoding is unsupported by endpoint.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 416, phrase: 'Range Not Satisfiable', category: '4xx', categoryName: 'Client Error', summary: 'Requested byte Range lies outside the resource bounds.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 417, phrase: 'Expectation Failed', category: '4xx', categoryName: 'Client Error', summary: 'Expect header requirement could not be satisfied by server.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 418, phrase: "I'm a teapot", category: '4xx', categoryName: 'Client Error', summary: 'Historic April Fools Hyper Text Coffee Pot Control Protocol status.', cacheable: false, retryable: false, spec: 'RFC 2324' },
  { code: 422, phrase: 'Unprocessable Content', category: '4xx', categoryName: 'Client Error', summary: 'Well-formed JSON/XML syntax but semantic validation failed.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 425, phrase: 'Too Early', category: '4xx', categoryName: 'Client Error', summary: 'Server refuses TLS 1.3 0-RTT early data to prevent replay.', cacheable: false, retryable: true, spec: 'RFC 8470' },
  { code: 426, phrase: 'Upgrade Required', category: '4xx', categoryName: 'Client Error', summary: 'Client must switch to a newer protocol listed in Upgrade header.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 428, phrase: 'Precondition Required', category: '4xx', categoryName: 'Client Error', summary: 'Origin requires conditional headers like If-Match to prevent lost updates.', cacheable: false, retryable: false, spec: 'RFC 6585' },
  { code: 429, phrase: 'Too Many Requests', category: '4xx', categoryName: 'Client Error', summary: 'Rate limit exceeded; honor Retry-After before retrying.', cacheable: false, retryable: true, spec: 'RFC 6585' },
  { code: 431, phrase: 'Request Header Fields Too Large', category: '4xx', categoryName: 'Client Error', summary: 'Cookies or headers exceed server header buffer limits.', cacheable: false, retryable: false, spec: 'RFC 6585' },
  { code: 451, phrase: 'Unavailable For Legal Reasons', category: '4xx', categoryName: 'Client Error', summary: 'Access blocked due to legal demand, DMCA, or regional regulation.', cacheable: true, retryable: false, spec: 'RFC 7725' },
  { code: 500, phrase: 'Internal Server Error', category: '5xx', categoryName: 'Server Error', summary: 'Unhandled server exception or unexpected failure.', cacheable: false, retryable: true, spec: 'RFC 9110' },
  { code: 501, phrase: 'Not Implemented', category: '5xx', categoryName: 'Server Error', summary: 'Server does not support the requested HTTP method or feature.', cacheable: true, retryable: false, spec: 'RFC 9110' },
  { code: 502, phrase: 'Bad Gateway', category: '5xx', categoryName: 'Server Error', summary: 'Reverse proxy or gateway received an invalid response from upstream.', cacheable: false, retryable: true, spec: 'RFC 9110' },
  { code: 503, phrase: 'Service Unavailable', category: '5xx', categoryName: 'Server Error', summary: 'Server temporarily overloaded or in maintenance; check Retry-After.', cacheable: false, retryable: true, spec: 'RFC 9110' },
  { code: 504, phrase: 'Gateway Timeout', category: '5xx', categoryName: 'Server Error', summary: 'Upstream server failed to respond before the proxy timeout elapsed.', cacheable: false, retryable: true, spec: 'RFC 9110' },
  { code: 505, phrase: 'HTTP Version Not Supported', category: '5xx', categoryName: 'Server Error', summary: 'Server does not support the HTTP protocol major version.', cacheable: false, retryable: false, spec: 'RFC 9110' },
  { code: 507, phrase: 'Insufficient Storage', category: '5xx', categoryName: 'Server Error', summary: 'Server lacks storage space needed to complete the representation.', cacheable: false, retryable: false, spec: 'RFC 4918' },
  { code: 511, phrase: 'Network Authentication Required', category: '5xx', categoryName: 'Server Error', summary: 'Captive portal requires network login before internet access.', cacheable: false, retryable: false, spec: 'RFC 6585' }
];

export function searchHttpStatuses(query: string, category?: string): HttpStatusEntry[] {
  const q = query.trim().toLowerCase();
  return HTTP_STATUS_ENTRIES.filter((item) => {
    if (category && category !== 'all' && item.category !== category) return false;
    if (!q) return true;
    return (
      String(item.code).includes(q) ||
      item.phrase.toLowerCase().includes(q) ||
      item.summary.toLowerCase().includes(q) ||
      item.spec.toLowerCase().includes(q)
    );
  });
}

export const HTTP_HEADER_ENTRIES: readonly HttpHeaderEntry[] = [
  { name: 'Accept', direction: 'Request', category: 'Content', description: 'Declares media types the client can process, optionally with quality weights.', example: 'Accept: application/json, text/plain;q=0.8' },
  { name: 'Accept-Encoding', direction: 'Request', category: 'Content', description: 'Lists compression algorithms supported by the client.', example: 'Accept-Encoding: gzip, deflate, br, zstd' },
  { name: 'Accept-Language', direction: 'Request', category: 'Content', description: 'Indicates preferred natural languages and locales.', example: 'Accept-Language: en-US,en;q=0.9,es;q=0.8' },
  { name: 'Access-Control-Allow-Origin', direction: 'Response', category: 'CORS', description: 'Specifies origins permitted by browsers to read cross-origin responses.', example: 'Access-Control-Allow-Origin: https://app.example.com' },
  { name: 'Access-Control-Allow-Methods', direction: 'Response', category: 'CORS', description: 'Lists HTTP methods allowed during CORS preflight responses.', example: 'Access-Control-Allow-Methods: GET, POST, PUT, DELETE' },
  { name: 'Access-Control-Allow-Headers', direction: 'Response', category: 'CORS', description: 'Lists custom request headers allowed in cross-origin requests.', example: 'Access-Control-Allow-Headers: Authorization, Content-Type' },
  { name: 'Access-Control-Allow-Credentials', direction: 'Response', category: 'CORS', description: 'Permits cookies and authorization headers on cross-origin requests.', example: 'Access-Control-Allow-Credentials: true' },
  { name: 'Authorization', direction: 'Request', category: 'Auth', description: 'Carries authentication credentials such as Bearer tokens or Basic auth.', example: 'Authorization: Bearer eyJhbGciOiJIUzI1NiIs...' },
  { name: 'Cache-Control', direction: 'Both', category: 'Caching', description: 'Controls browser, CDN, and proxy caching lifetimes and revalidation rules.', example: 'Cache-Control: public, max-age=3600, stale-while-revalidate=60' },
  { name: 'Content-Disposition', direction: 'Response', category: 'Content', description: 'Hints whether content displays inline or triggers a file download.', example: 'Content-Disposition: attachment; filename="report.pdf"' },
  { name: 'Content-Encoding', direction: 'Both', category: 'Content', description: 'Indicates compression encoding applied to the transferred payload.', example: 'Content-Encoding: br' },
  { name: 'Content-Length', direction: 'Both', category: 'Transport', description: 'Exact byte length of the HTTP message body.', example: 'Content-Length: 1024' },
  { name: 'Content-Security-Policy', direction: 'Response', category: 'Security', description: 'Restricts allowed script, style, worker, and connect origins to mitigate XSS.', example: "Content-Security-Policy: default-src 'self'; object-src 'none'" },
  { name: 'Content-Type', direction: 'Both', category: 'Content', description: 'Media type and optional charset or multipart boundary of the body.', example: 'Content-Type: application/json; charset=utf-8' },
  { name: 'Cookie', direction: 'Request', category: 'Auth', description: 'Sends stored HTTP cookies matching the request domain and path.', example: 'Cookie: session_id=abc123; theme=dark' },
  { name: 'Cross-Origin-Embedder-Policy', direction: 'Response', category: 'Security', description: 'Requires subresources to opt in via CORP/CORS for SharedArrayBuffer isolation.', example: 'Cross-Origin-Embedder-Policy: require-corp' },
  { name: 'Cross-Origin-Opener-Policy', direction: 'Response', category: 'Security', description: 'Isolates browsing context group from cross-origin windows.', example: 'Cross-Origin-Opener-Policy: same-origin' },
  { name: 'ETag', direction: 'Response', category: 'Caching', description: 'Opaque entity tag validator representing a specific version of a resource.', example: 'ETag: W/"64a2-f8b19c"' },
  { name: 'Forwarded', direction: 'Request', category: 'Routing', description: 'Standardized proxy header carrying original client IP, host, and protocol.', example: 'Forwarded: for=192.0.2.60;proto=https;by=203.0.113.43' },
  { name: 'Host', direction: 'Request', category: 'Routing', description: 'Target host and optional port for virtual hosting on HTTP/1.1 servers.', example: 'Host: api.example.com' },
  { name: 'If-Match', direction: 'Request', category: 'Conditional', description: 'Makes mutations conditional on the current resource ETag matching.', example: 'If-Match: "v42-9a8b"' },
  { name: 'If-None-Match', direction: 'Request', category: 'Conditional', description: 'Requests body only if ETag changed; otherwise server returns 304.', example: 'If-None-Match: W/"64a2-f8b19c"' },
  { name: 'Last-Modified', direction: 'Response', category: 'Caching', description: 'HTTP-date timestamp when the origin last modified the resource.', example: 'Last-Modified: Wed, 21 Oct 2025 07:28:00 GMT' },
  { name: 'Location', direction: 'Response', category: 'Routing', description: 'Target URI for 3xx redirects or newly created 201 resources.', example: 'Location: /api/v1/orders/9812' },
  { name: 'Origin', direction: 'Request', category: 'CORS', description: 'Scheme, host, and port initiating a fetch, XHR, or form submission.', example: 'Origin: https://jellykitsite.github.io' },
  { name: 'Range', direction: 'Request', category: 'Transport', description: 'Requests specific byte intervals of a resource for resume or seeking.', example: 'Range: bytes=0-1048575' },
  { name: 'Referer', direction: 'Request', category: 'Routing', description: 'Partial or full address of the previous page linking to the request.', example: 'Referer: https://example.com/docs/' },
  { name: 'Referrer-Policy', direction: 'Response', category: 'Security', description: 'Controls how much referrer information is shared on outbound navigation.', example: 'Referrer-Policy: strict-origin-when-cross-origin' },
  { name: 'Retry-After', direction: 'Response', category: 'Transport', description: 'Seconds or HTTP-date indicating when to retry after 429 or 503.', example: 'Retry-After: 30' },
  { name: 'Set-Cookie', direction: 'Response', category: 'Auth', description: 'Instructs the browser to store a cookie with security attributes.', example: 'Set-Cookie: sid=xyz; Path=/; HttpOnly; Secure; SameSite=Lax' },
  { name: 'Strict-Transport-Security', direction: 'Response', category: 'Security', description: 'Enforces HTTPS-only connections for the host and optional subdomains.', example: 'Strict-Transport-Security: max-age=31536000; includeSubDomains' },
  { name: 'User-Agent', direction: 'Request', category: 'Routing', description: 'Identifies the client application, browser, OS, or SDK.', example: 'User-Agent: Mozilla/5.0 ...' },
  { name: 'Vary', direction: 'Response', category: 'Caching', description: 'Lists request headers that affect response representation for cache keys.', example: 'Vary: Accept-Encoding, Origin' },
  { name: 'WWW-Authenticate', direction: 'Response', category: 'Auth', description: 'Advertises authentication scheme and realm on 401 responses.', example: 'WWW-Authenticate: Bearer realm="api"' },
  { name: 'X-Content-Type-Options', direction: 'Response', category: 'Security', description: 'Prevents MIME-type sniffing away from declared Content-Type.', example: 'X-Content-Type-Options: nosniff' },
  { name: 'X-Forwarded-For', direction: 'Request', category: 'Routing', description: 'De facto proxy header listing client and upstream proxy IP addresses.', example: 'X-Forwarded-For: 203.0.113.195, 70.41.3.18' },
  { name: 'X-Frame-Options', direction: 'Response', category: 'Security', description: 'Legacy clickjacking defense controlling iframe embedding.', example: 'X-Frame-Options: DENY' }
];

export function searchHttpHeaders(query: string, category?: string, direction?: string): HttpHeaderEntry[] {
  const q = query.trim().toLowerCase();
  return HTTP_HEADER_ENTRIES.filter((h) => {
    if (category && category !== 'all' && h.category !== category) return false;
    if (direction && direction !== 'all' && h.direction !== direction) return false;
    if (!q) return true;
    return (
      h.name.toLowerCase().includes(q) ||
      h.description.toLowerCase().includes(q) ||
      h.example.toLowerCase().includes(q)
    );
  });
}

export const MIME_TYPE_ENTRIES: readonly MimeTypeEntry[] = [
  { mime: 'text/html', extensions: ['.html', '.htm'], category: 'Web', description: 'HTML5 hypertext document', isText: true, compressible: true },
  { mime: 'text/css', extensions: ['.css'], category: 'Web', description: 'Cascading Style Sheets', isText: true, compressible: true },
  { mime: 'text/javascript', extensions: ['.js', '.mjs', '.cjs'], category: 'Web', description: 'ECMAScript / JavaScript module or script', isText: true, compressible: true },
  { mime: 'application/wasm', extensions: ['.wasm'], category: 'Web', description: 'WebAssembly binary module', isText: false, compressible: true },
  { mime: 'application/json', extensions: ['.json', '.map'], category: 'Data', description: 'JSON structured data or sourcemap', isText: true, compressible: true },
  { mime: 'application/ld+json', extensions: ['.jsonld'], category: 'Data', description: 'JSON-LD linked semantic data', isText: true, compressible: true },
  { mime: 'application/xml', extensions: ['.xml', '.xsl'], category: 'Data', description: 'Extensible Markup Language', isText: true, compressible: true },
  { mime: 'application/yaml', extensions: ['.yaml', '.yml'], category: 'Data', description: 'YAML configuration and serialization', isText: true, compressible: true },
  { mime: 'text/csv', extensions: ['.csv'], category: 'Data', description: 'Comma-separated values spreadsheet', isText: true, compressible: true },
  { mime: 'text/tab-separated-values', extensions: ['.tsv'], category: 'Data', description: 'Tab-separated tabular data', isText: true, compressible: true },
  { mime: 'text/plain', extensions: ['.txt', '.log', '.env'], category: 'Document', description: 'Plain UTF-8 text file', isText: true, compressible: true },
  { mime: 'text/markdown', extensions: ['.md', '.markdown'], category: 'Document', description: 'Markdown formatted text', isText: true, compressible: true },
  { mime: 'application/x-tex', extensions: ['.tex', '.sty'], category: 'Document', description: 'TeX / LaTeX source document', isText: true, compressible: true },
  { mime: 'application/pdf', extensions: ['.pdf'], category: 'Document', description: 'Portable Document Format', isText: false, compressible: false },
  { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', extensions: ['.docx'], category: 'Document', description: 'Microsoft Word OpenXML document', isText: false, compressible: false },
  { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', extensions: ['.xlsx'], category: 'Document', description: 'Microsoft Excel OpenXML workbook', isText: false, compressible: false },
  { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', extensions: ['.pptx'], category: 'Document', description: 'Microsoft PowerPoint OpenXML deck', isText: false, compressible: false },
  { mime: 'image/png', extensions: ['.png'], category: 'Image', description: 'Portable Network Graphics lossless bitmap', isText: false, compressible: false },
  { mime: 'image/jpeg', extensions: ['.jpg', '.jpeg'], category: 'Image', description: 'JPEG lossy photographic image', isText: false, compressible: false },
  { mime: 'image/webp', extensions: ['.webp'], category: 'Image', description: 'WebP modern raster image', isText: false, compressible: false },
  { mime: 'image/avif', extensions: ['.avif'], category: 'Image', description: 'AV1 Image File Format', isText: false, compressible: false },
  { mime: 'image/gif', extensions: ['.gif'], category: 'Image', description: 'Graphics Interchange Format', isText: false, compressible: false },
  { mime: 'image/svg+xml', extensions: ['.svg'], category: 'Image', description: 'Scalable Vector Graphics XML', isText: true, compressible: true },
  { mime: 'image/x-icon', extensions: ['.ico'], category: 'Image', description: 'Windows / browser favicon container', isText: false, compressible: true },
  { mime: 'image/bmp', extensions: ['.bmp'], category: 'Image', description: 'Uncompressed bitmap image', isText: false, compressible: true },
  { mime: 'audio/mpeg', extensions: ['.mp3'], category: 'Audio', description: 'MP3 MPEG audio stream', isText: false, compressible: false },
  { mime: 'audio/wav', extensions: ['.wav'], category: 'Audio', description: 'Waveform PCM audio container', isText: false, compressible: true },
  { mime: 'audio/ogg', extensions: ['.ogg', '.oga'], category: 'Audio', description: 'Ogg Vorbis / Opus audio', isText: false, compressible: false },
  { mime: 'audio/flac', extensions: ['.flac'], category: 'Audio', description: 'Free Lossless Audio Codec', isText: false, compressible: false },
  { mime: 'audio/aac', extensions: ['.aac', '.m4a'], category: 'Audio', description: 'Advanced Audio Coding', isText: false, compressible: false },
  { mime: 'video/mp4', extensions: ['.mp4', '.m4v'], category: 'Video', description: 'MPEG-4 Part 14 video container', isText: false, compressible: false },
  { mime: 'video/webm', extensions: ['.webm'], category: 'Video', description: 'WebM VP8/VP9/AV1 video', isText: false, compressible: false },
  { mime: 'video/quicktime', extensions: ['.mov'], category: 'Video', description: 'Apple QuickTime movie', isText: false, compressible: false },
  { mime: 'font/woff2', extensions: ['.woff2'], category: 'Font', description: 'Web Open Font Format 2.0', isText: false, compressible: false },
  { mime: 'font/woff', extensions: ['.woff'], category: 'Font', description: 'Web Open Font Format 1.0', isText: false, compressible: false },
  { mime: 'font/ttf', extensions: ['.ttf'], category: 'Font', description: 'TrueType Font', isText: false, compressible: true },
  { mime: 'font/otf', extensions: ['.otf'], category: 'Font', description: 'OpenType Font', isText: false, compressible: true },
  { mime: 'application/zip', extensions: ['.zip'], category: 'Archive', description: 'ZIP compressed archive', isText: false, compressible: false },
  { mime: 'application/gzip', extensions: ['.gz'], category: 'Archive', description: 'Gzip compressed stream', isText: false, compressible: false },
  { mime: 'application/x-tar', extensions: ['.tar'], category: 'Archive', description: 'POSIX Tape Archive', isText: false, compressible: true },
  { mime: 'application/x-7z-compressed', extensions: ['.7z'], category: 'Archive', description: '7-Zip LZMA archive', isText: false, compressible: false },
  { mime: 'application/x-www-form-urlencoded', extensions: [], category: 'Data', description: 'URL-encoded HTML form submission payload', isText: true, compressible: true },
  { mime: 'multipart/form-data', extensions: [], category: 'Data', description: 'Multipart binary/file upload form payload', isText: false, compressible: false },
  { mime: 'application/octet-stream', extensions: ['.bin', '.exe', '.dll'], category: 'Binary', description: 'Arbitrary opaque binary stream', isText: false, compressible: false }
];

export function searchMimeTypes(query: string, category?: string): MimeTypeEntry[] {
  const raw = query.trim().toLowerCase();
  const extNormalized = raw.startsWith('.') ? raw : `.${raw}`;
  return MIME_TYPE_ENTRIES.filter((entry) => {
    if (category && category !== 'all' && entry.category !== category) return false;
    if (!raw) return true;
    return (
      entry.mime.toLowerCase().includes(raw) ||
      entry.extensions.some((ext) => ext === extNormalized || ext.includes(raw)) ||
      entry.description.toLowerCase().includes(raw)
    );
  });
}
