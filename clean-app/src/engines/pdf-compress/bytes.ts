export function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** Writes a byte string as a PDF string, choosing literal or hex form, whichever is shorter. */
export function encodePdfString(bytes: Uint8Array): string {
  let lit = '(';
  let litLen = 2;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0x28 || b === 0x29 || b === 0x5c) { lit += '\\' + String.fromCharCode(b); litLen += 2; }
    else if (b === 0x0d) { lit += '\\r'; litLen += 2; }
    else { lit += String.fromCharCode(b); litLen += 1; }
  }
  lit += ')';
  const hexLen = 2 + bytes.length * 2;
  if (litLen <= hexLen) return lit;
  let hex = '<';
  for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0');
  return hex + '>';
}
