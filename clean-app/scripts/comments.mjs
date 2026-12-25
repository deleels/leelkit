import { parse } from '@babel/parser';

const DIRECTIVE = /^(@ts-expect-error |\/ <reference |@vitest-environment |eslint-disable-next-line |[@#]__PURE__|https?:\/\/)/;

export function parseSource(source) {
  return parse(source, { sourceType: 'module', allowReturnOutsideFunction: true, errorRecovery: true, plugins: ['typescript', 'jsx'] });
}

export function walk(node, visit) {
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit);
    return;
  }
  if (!node || typeof node !== 'object' || typeof node.type !== 'string') return;
  visit(node);
  for (const [key, value] of Object.entries(node)) {
    if (key !== 'loc' && !key.endsWith('Comments')) walk(value, visit);
  }
}

export function commentGroups(ast, source) {
  const groups = [];
  for (const comment of ast.comments) {
    const text = comment.value.replace(/\s*\n\s*\*?/g, ' ').replace(/^\*/, '').trim();
    const last = groups.at(-1);
    const joins = last && comment.type === 'CommentLine' && last.type === 'CommentLine' && source.slice(last.end, comment.start).trim() === '';
    if (joins && !DIRECTIVE.test(text) && !DIRECTIVE.test(last.text)) {
      last.text = `${last.text} ${text}`.replace(/\s+/g, ' ');
      last.end = comment.end;
    } else {
      groups.push({ type: comment.type, text: text.replace(/\s+/g, ' '), start: comment.start, end: comment.end, line: comment.loc.start.line });
    }
  }
  return groups.filter(({ text }) => !DIRECTIVE.test(text) && !/https?:\/\/\S+/.test(text));
}
