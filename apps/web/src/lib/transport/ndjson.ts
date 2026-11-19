export const MAX_LINE_BYTES = 4096;

const encoder = new TextEncoder();

export class LineSplitter {
  private decoder = new TextDecoder('utf-8');
  private buf = '';
  private bufBytes = 0;
  private discarding = false;
  private dropped = 0;

  get droppedLines(): number {
    return this.dropped;
  }

  feed(chunk: Uint8Array): string[] {
    const text = this.decoder.decode(chunk, { stream: true });
    const out: string[] = [];
    let rest = text;
    for (;;) {
      const idx = rest.indexOf('\n');
      if (idx === -1) {
        this.append(rest);
        break;
      }
      this.append(rest.slice(0, idx));
      rest = rest.slice(idx + 1);
      if (this.discarding) {
        this.discarding = false;
      } else {
        out.push(this.buf.endsWith('\r') ? this.buf.slice(0, -1) : this.buf);
      }
      this.buf = '';
      this.bufBytes = 0;
    }
    return out;
  }

  private append(part: string): void {
    if (this.discarding || part === '') return;
    this.buf += part;
    this.bufBytes += encoder.encode(part).length;
    // a trailing \r does not count toward the limit
    const limit = MAX_LINE_BYTES + (this.buf.endsWith('\r') ? 1 : 0);
    if (this.bufBytes > limit) {
      this.discarding = true;
      this.dropped += 1;
      this.buf = '';
      this.bufBytes = 0;
    }
  }
}

export function parseLine(line: string): unknown | null {
  const s = line.trim();
  if (!s.startsWith('{')) return null;
  try {
    const v: unknown = JSON.parse(s);
    return v !== null && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}
