import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import m43Tools from '../../src/tools/developer/batch-m4-3';
import m43I18n from '../../src/i18n/tools/m4_3.json';

const mockSetStatusText = vi.fn();
vi.mock('../../src/components/shell/ToolShell', () => ({
  useToolShell: () => ({
    setStatusText: mockSetStatusText,
    setHeaderActions: vi.fn()
  })
}));

import BatchM43Ui from '../../src/tools/developer/batch-m4-3-ui';
import {
  buildQueryString,
  buildUtmUrl,
  calculateIpv4Subnet,
  calculateIpv6Subnet,
  cleanSingleUrl,
  cleanUrlBatch,
  convertCurlToTargets,
  convertIpFormats,
  generateAxiosSnippet,
  generateCurlSnippet,
  generateFetchSnippet,
  generateHttpieSnippet,
  ipRangeToCidr,
  parseCurlCommand,
  parseGitHubUrl,
  parseQueryString,
  parseUrlDetails,
  searchHttpHeaders,
  searchHttpStatuses,
  searchMimeTypes,
  splitCidr,
  type ParsedHttpRequest
} from '../../src/engines/network-http';

const EXPECTED_SLUGS = [
  'axios-generator',
  'cidr-splitter',
  'curl-converter',
  'curl-generator',
  'fetch-generator',
  'github-url-parser',
  'http-client',
  'http-headers-reference',
  'http-status',
  'httpie-generator',
  'ip-converter',
  'ip-range-to-cidr',
  'ipv6-calculator',
  'mime-lookup',
  'query-string-builder',
  'query-string-parser',
  'subnet-calculator',
  'url-cleaner',
  'url-parser',
  'utm-builder',
  'utm-cleaner'
] as const;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('M4.3 Batch Manifest & i18n Coverage', () => {
  it('registers all 21 M4.3 developer tools with original English i18n metadata', () => {
    expect(m43Tools).toHaveLength(21);
    const slugs = m43Tools.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());

    for (const tool of m43Tools) {
      expect(tool.category).toBe('developer');
      expect(tool.milestone).toBe('M4.3');
      expect(typeof tool.load).toBe('function');
      const meta = (m43I18n as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(meta).toBeDefined();
      expect(meta.name.length).toBeGreaterThan(2);
      expect(meta.shortDesc.length).toBeGreaterThan(12);
    }
  });
});

describe('M4.3 IPv4 & IPv6 BigInt Network Math', () => {
  it('calculates IPv4 subnets including /24, /31 RFC 3021, /32, and netmask override', () => {
    const s24 = calculateIpv4Subnet('192.168.10.42/24');
    expect(s24.networkAddress).toBe('192.168.10.0');
    expect(s24.broadcastAddress).toBe('192.168.10.255');
    expect(s24.subnetMask).toBe('255.255.255.0');
    expect(s24.wildcardMask).toBe('0.0.0.255');
    expect(s24.firstUsable).toBe('192.168.10.1');
    expect(s24.lastUsable).toBe('192.168.10.254');
    expect(s24.usableHosts).toBe(254);
    expect(s24.ipClass).toBe('C');
    expect(s24.scope).toContain('RFC 1918');

    const s31 = calculateIpv4Subnet('10.0.0.0', '255.255.255.254');
    expect(s31.cidr).toBe(31);
    expect(s31.firstUsable).toBe('10.0.0.0');
    expect(s31.lastUsable).toBe('10.0.0.1');
    expect(s31.usableHosts).toBe(2);

    const s32 = calculateIpv4Subnet('8.8.8.8/32');
    expect(s32.usableHosts).toBe(1);
    expect(s32.firstUsable).toBe('8.8.8.8');
    expect(s32.lastUsable).toBe('8.8.8.8');

    expect(() => calculateIpv4Subnet('999.1.1.1/24')).toThrow();
    expect(() => calculateIpv4Subnet('10.0.0.1', '255.0.255.0')).toThrow(/Non-contiguous/);
  });

  it('splits IPv4 and IPv6 CIDR blocks accurately', () => {
    const v4 = splitCidr('10.10.0.0/22', 24);
    expect(v4.version).toBe(4);
    expect(v4.subnets).toHaveLength(4);
    expect(v4.subnets.map((s) => s.cidr)).toEqual([
      '10.10.0.0/24',
      '10.10.1.0/24',
      '10.10.2.0/24',
      '10.10.3.0/24'
    ]);

    const v6 = splitCidr('2001:db8:1200::/48', 50);
    expect(v6.version).toBe(6);
    expect(v6.subnets).toHaveLength(4);
    expect(v6.subnets[0].cidr).toBe('2001:db8:1200::/50');
    expect(v6.subnets[1].cidr).toBe('2001:db8:1200:4000::/50');
    expect(v6.subnets[3].cidr).toBe('2001:db8:1200:c000::/50');
  });

  it('aggregates IPv4 and IPv6 ranges into minimal CIDR blocks', () => {
    const v4 = ipRangeToCidr('192.168.1.0', '192.168.3.255');
    expect(v4.version).toBe(4);
    expect(v4.cidrs).toEqual(['192.168.1.0/24', '192.168.2.0/23']);
    expect(v4.totalAddresses).toBe('768');

    const v6 = ipRangeToCidr('2001:db8::', '2001:db8:0:1::ffff');
    expect(v6.version).toBe(6);
    expect(v6.cidrs.length).toBeGreaterThanOrEqual(1);
    expect(v6.cidrs[0]).toBe('2001:db8::/64');
  });

  it('computes 128-bit BigInt IPv6 subnets, RFC 5952 compression, and embedded IPv4', () => {
    const res = calculateIpv6Subnet('2001:0db8:0000:0000:0000:0000:0000:0001/48');
    expect(res.compressed).toBe('2001:db8::1');
    expect(res.expanded).toBe('2001:0db8:0000:0000:0000:0000:0000:0001');
    expect(res.networkAddress).toBe('2001:db8::');
    expect(res.lastAddress).toBe('2001:db8:0:ffff:ffff:ffff:ffff:ffff');
    expect(res.scope).toContain('Documentation');
    expect(res.solicitedNodeMulticast).toBe('ff02::1:ff00:1');
    expect(res.reversePtr.endsWith('.ip6.arpa')).toBe(true);

    const mapped = calculateIpv6Subnet('::ffff:192.0.2.128/96');
    expect(mapped.scope).toContain('IPv4-Mapped');
    expect(mapped.expanded).toBe('0000:0000:0000:0000:0000:ffff:c000:0280');
  });

  it('converts IPv4 and IPv6 across decimal, hex, binary, octal, and PTR', () => {
    const fromDotted = convertIpFormats('192.168.1.1');
    expect(fromDotted.decimal).toBe('3232235777');
    expect(fromDotted.hex).toBe('0xC0A80101');
    expect(fromDotted.binary).toBe('11000000.10101000.00000001.00000001');
    expect(fromDotted.octal).toBe('0300.0250.0001.0001');
    expect(fromDotted.reversePtr).toBe('1.1.168.192.in-addr.arpa');

    expect(convertIpFormats('3232235777').canonical).toBe('192.168.1.1');
    expect(convertIpFormats('0xC0A80101').canonical).toBe('192.168.1.1');
    expect(convertIpFormats('2001:db8::1').hex).toBe('0x20010DB8000000000000000000000001');
  });
});

describe('M4.3 cURL Parser & HTTP Code Generators', () => {
  it('parses complex multiline cURL commands into Fetch, Axios, and HTTPie', () => {
    const cmd = `curl -X POST 'https://api.example.com/v1/items?env=prod' \\
      -H 'Content-Type: application/json' \\
      -u 'alice:s3cr3t' \\
      -L --compressed \\
      --data-raw '{"name":"widget","count":3}'`;

    const converted = convertCurlToTargets(cmd);
    expect(converted.parsed.method).toBe('POST');
    expect(converted.parsed.url).toBe('https://api.example.com/v1/items');
    expect(converted.parsed.queryParams).toEqual([{ key: 'env', value: 'prod' }]);
    expect(converted.parsed.basicAuth).toEqual({ username: 'alice', password: 's3cr3t' });
    expect(converted.parsed.bodyType).toBe('json');

    expect(converted.fetch).toContain('await fetch("https://api.example.com/v1/items?env=prod"');
    expect(converted.fetch).toContain('"Authorization": "Basic ');
    expect(converted.axios).toContain("import axios from 'axios';");
    expect(converted.axios).toContain('auth: { username: "alice", password: "s3cr3t" }');
    expect(converted.httpie).toContain('http');
    expect(converted.httpie).toContain('count:=3');
  });

  it('handles -G/--get and generates clean snippets from ParsedHttpRequest', () => {
    const parsedGet = parseCurlCommand('curl -G https://example.com/search -d "q=clean room"');
    expect(parsedGet.method).toBe('GET');
    expect(parsedGet.queryParams).toEqual([{ key: 'q', value: 'clean room' }]);

    const req: ParsedHttpRequest = {
      method: 'PUT',
      url: 'https://api.test.dev/users/7',
      headers: [{ key: 'Content-Type', value: 'application/json' }],
      queryParams: [{ key: 'notify', value: 'true' }],
      body: '{"active":true}',
      bodyType: 'json',
      formFields: [],
      followRedirects: false,
      insecure: false,
      compressed: false,
      warnings: []
    };

    expect(generateCurlSnippet(req, { multiline: false })).toContain("curl -X PUT 'https://api.test.dev/users/7?notify=true'");
    expect(generateFetchSnippet(req, { typescript: true })).toContain('const data: unknown = await response.json();');
    expect(generateAxiosSnippet(req, { typescript: true })).toContain('axios.request<unknown>');
    expect(generateHttpieSnippet(req)).toContain('PUT');
  });
});

describe('M4.3 URL, UTM, Query String & GitHub Parsers/Cleaners', () => {
  it('parses URLs, cleans tracking vs UTM-only params, and builds UTM URLs', () => {
    const parsed = parseUrlDetails('https://docs.example.com:8443/guide/setup?lang=en&tab=cli#install');
    expect(parsed.protocol).toBe('https');
    expect(parsed.hostname).toBe('docs.example.com');
    expect(parsed.port).toBe('8443');
    expect(parsed.segments).toEqual(['guide', 'setup']);
    expect(parsed.queryParams).toEqual([
      { key: 'lang', value: 'en' },
      { key: 'tab', value: 'cli' }
    ]);
    expect(parsed.hash).toBe('#install');

    const dirty = 'https://shop.test/p?id=99&utm_source=x&fbclid=abc123&gclid=xyz';
    const allClean = cleanSingleUrl(dirty, { mode: 'all-tracking' });
    expect(allClean.cleaned).toBe('https://shop.test/p?id=99');
    expect(allClean.removedParams.map((p) => p.key)).toEqual(['utm_source', 'fbclid', 'gclid']);

    const utmOnly = cleanSingleUrl(dirty, { mode: 'utm-only' });
    expect(utmOnly.cleaned).toBe('https://shop.test/p?id=99&fbclid=abc123&gclid=xyz');
    expect(cleanUrlBatch(`${dirty}\nhttps://a.test/?utm_medium=cpc`, { mode: 'utm-only' })).toHaveLength(2);

    const builtUtm = buildUtmUrl({
      baseUrl: 'https://jellykitsite.github.io/',
      source: 'X',
      medium: 'Social',
      campaign: 'Launch_2026',
      lowercaseValues: true
    });
    expect(builtUtm.url).toBe('https://jellykitsite.github.io/?utm_source=x&utm_medium=social&utm_campaign=launch_2026');
    expect(builtUtm.warnings).toHaveLength(0);
  });

  it('parses and builds query strings safely and parses GitHub URLs', () => {
    const qs = parseQueryString('?q=hello+world&tag=a&tag=b&filter[role]=admin&__proto__[bad]=1');
    expect(qs.grouped).toEqual({
      q: 'hello world',
      tag: ['a', 'b'],
      'filter[role]': 'admin',
      '__proto__[bad]': '1'
    });
    expect(qs.nested.filter).toEqual({ role: 'admin' });
    expect(({} as Record<string, unknown>).bad).toBeUndefined();

    const builtQs = buildQueryString(
      [
        { key: 'z', value: 'hello world' },
        { key: 'a', value: '1' },
        { key: 'empty', value: '' }
      ],
      { sortKeys: true, skipEmpty: true, plusForSpaces: true, includeLeadingQuestion: true }
    );
    expect(builtQs).toBe('?a=1&z=hello+world');

    const ghBlob = parseGitHubUrl('https://github.com/facebook/react/blob/main/packages/react/index.js#L1-L15');
    expect(ghBlob.kind).toBe('blob');
    expect(ghBlob.owner).toBe('facebook');
    expect(ghBlob.repo).toBe('react');
    expect(ghBlob.ref).toBe('main');
    expect(ghBlob.path).toBe('packages/react/index.js');
    expect(ghBlob.lineRange).toBe('L1-L15');
    expect(ghBlob.rawFileUrl).toBe('https://raw.githubusercontent.com/facebook/react/main/packages/react/index.js');

    const ghSsh = parseGitHubUrl('git@github.com:nodejs/node.git');
    expect(ghSsh.kind).toBe('repo');
    expect(ghSsh.httpsCloneUrl).toBe('https://github.com/nodejs/node.git');
  });

  it('searches HTTP status codes, headers, and MIME types offline', () => {
    expect(searchHttpStatuses('429')[0].phrase).toBe('Too Many Requests');
    expect(searchHttpStatuses('', '5xx').every((s) => s.category === '5xx')).toBe(true);

    expect(searchHttpHeaders('Cache-Control')[0].category).toBe('Caching');
    expect(searchHttpHeaders('', 'CORS').length).toBeGreaterThanOrEqual(4);

    expect(searchMimeTypes('.webp')[0].mime).toBe('image/webp');
    expect(searchMimeTypes('application/json')[0].extensions).toContain('.json');
  });
});

describe('M4.3 UI Behavior & http-client Offline/CORS Guard', () => {
  it('never calls fetch() on mount for http-client and shows CORS/offline notice until Send is clicked', async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        statusText: 'OK',
        headers: { 'content-type': 'application/json' }
      })
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const httpClientTool = m43Tools.find((t) => t.slug === 'http-client')!;

    await act(async () => {
      root.render(createElement(BatchM43Ui, { tool: httpClientTool }));
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    const notice = container.querySelector('[data-testid="http-client-cors-notice"]')?.textContent ?? '';
    expect(notice).toContain('CORS');

    const sendBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Send')
    )!;
    expect(sendBtn).toBeDefined();

    await act(async () => {
      sendBtn.click();
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const output = container.querySelector('[data-testid="m43-output"]')?.textContent ?? '';
    expect(output).toContain('200 OK');
    expect(output).toContain('"ok": true');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('consumes initialFile in curl-converter', async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const curlTool = m43Tools.find((t) => t.slug === 'curl-converter')!;
    const file = new File(["curl -X DELETE https://api.example.com/posts/9"], 'req.sh', { type: 'text/plain' });
    let cleared = false;

    await act(async () => {
      root.render(
        createElement(BatchM43Ui, {
          tool: curlTool,
          initialFile: file,
          onClearInitialFile: () => {
            cleared = true;
          }
        })
      );
    });

    await vi.waitFor(async () => {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 15));
      });
      expect(cleared).toBe(true);
    });

    const output = container.querySelector('[data-testid="m43-output"]')?.textContent ?? '';
    expect(output).toContain('https://api.example.com/posts/9');
    expect(output).toContain('"DELETE"');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
