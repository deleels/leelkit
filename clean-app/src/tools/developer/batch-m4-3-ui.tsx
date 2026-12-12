import { useEffect, useState } from 'react';
import type { ToolComponentProps } from '../../types/tool';
import { lazyComponent } from '../../utils/lazy-component';

const CidrSplitterTool = lazyComponent(() => import('./batch-m4-3-ui-a').then((m) => m.CidrSplitterTool));
const CurlConverterTool = lazyComponent(() => import('./batch-m4-3-ui-a').then((m) => m.CurlConverterTool));
const IpConverterTool = lazyComponent(() => import('./batch-m4-3-ui-a').then((m) => m.IpConverterTool));
const IpRangeToCidrTool = lazyComponent(() => import('./batch-m4-3-ui-a').then((m) => m.IpRangeToCidrTool));
const Ipv6CalculatorTool = lazyComponent(() => import('./batch-m4-3-ui-a').then((m) => m.Ipv6CalculatorTool));
const RequestGeneratorOrClientTool = lazyComponent(() => import('./batch-m4-3-ui-a').then((m) => m.RequestGeneratorOrClientTool));
const SubnetCalculatorTool = lazyComponent(() => import('./batch-m4-3-ui-a').then((m) => m.SubnetCalculatorTool));
const GitHubUrlParserTool = lazyComponent(() => import('./batch-m4-3-ui-b').then((m) => m.GitHubUrlParserTool));
const HttpHeadersReferenceTool = lazyComponent(() => import('./batch-m4-3-ui-b').then((m) => m.HttpHeadersReferenceTool));
const HttpStatusReferenceTool = lazyComponent(() => import('./batch-m4-3-ui-b').then((m) => m.HttpStatusReferenceTool));
const MimeLookupTool = lazyComponent(() => import('./batch-m4-3-ui-b').then((m) => m.MimeLookupTool));
const QueryStringBuilderTool = lazyComponent(() => import('./batch-m4-3-ui-b').then((m) => m.QueryStringBuilderTool));
const QueryStringParserTool = lazyComponent(() => import('./batch-m4-3-ui-b').then((m) => m.QueryStringParserTool));
const UrlOrUtmCleanerTool = lazyComponent(() => import('./batch-m4-3-ui-b').then((m) => m.UrlOrUtmCleanerTool));
const UrlParserTool = lazyComponent(() => import('./batch-m4-3-ui-b').then((m) => m.UrlParserTool));
const UtmBuilderTool = lazyComponent(() => import('./batch-m4-3-ui-b').then((m) => m.UtmBuilderTool));

function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsText(file);
  });
}

export default function BatchM43Ui({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  const [initialText, setInitialText] = useState<string | undefined>(undefined);

  useEffect(() => {
    setInitialText(undefined);
  }, [tool.slug]);

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    void readFileText(initialFile).then((txt) => {
      if (!active) return;
      setInitialText(txt);
      onClearInitialFile?.();
    });
    return () => {
      active = false;
    };
  }, [initialFile, onClearInitialFile]);

  switch (tool.slug) {
    case 'subnet-calculator':
      return <SubnetCalculatorTool />;
    case 'cidr-splitter':
      return <CidrSplitterTool />;
    case 'ip-range-to-cidr':
      return <IpRangeToCidrTool />;
    case 'ipv6-calculator':
      return <Ipv6CalculatorTool />;
    case 'ip-converter':
      return <IpConverterTool />;
    case 'curl-converter':
      return <CurlConverterTool initialText={initialText} />;
    case 'curl-generator':
      return <RequestGeneratorOrClientTool mode="curl" />;
    case 'fetch-generator':
      return <RequestGeneratorOrClientTool mode="fetch" />;
    case 'axios-generator':
      return <RequestGeneratorOrClientTool mode="axios" />;
    case 'httpie-generator':
      return <RequestGeneratorOrClientTool mode="httpie" />;
    case 'http-client':
      return <RequestGeneratorOrClientTool mode="client" />;
    case 'url-parser':
      return <UrlParserTool />;
    case 'url-cleaner':
      return <UrlOrUtmCleanerTool mode="all-tracking" initialText={initialText} />;
    case 'utm-cleaner':
      return <UrlOrUtmCleanerTool mode="utm-only" initialText={initialText} />;
    case 'utm-builder':
      return <UtmBuilderTool />;
    case 'query-string-parser':
      return <QueryStringParserTool initialText={initialText} />;
    case 'query-string-builder':
      return <QueryStringBuilderTool />;
    case 'github-url-parser':
      return <GitHubUrlParserTool />;
    case 'http-status':
      return <HttpStatusReferenceTool />;
    case 'http-headers-reference':
      return <HttpHeadersReferenceTool />;
    case 'mime-lookup':
      return <MimeLookupTool />;
    default:
      return <UrlParserTool />;
  }
}
