import fs from 'node:fs';
import path from 'node:path';
import type { Plugin, ViteDevServer } from 'vite';

/**
 * 갈무리(Galmuri, OFL-1.1) BDF 비트맵 폰트에서 소스 코드에 실제로 쓰인 글자만 뽑아
 * `virtual:galmuri-subset` 모듈로 제공한다. (크기별 BDF 원본은 약 3MB라서 그대로 번들하지 않는다.)
 * 새 한글 문구를 추가하면 개발 서버가 글자 집합 변화를 감지해서 자동으로 다시 불러온다.
 */
const VIRTUAL_ID = 'virtual:galmuri-subset';
const RESOLVED_ID = '\0' + VIRTUAL_ID;
const SIZES = [7, 9, 11, 14] as const;
const ALWAYS = [...Array(95).keys()].map((i) => i + 32).concat([63, 0xb7, 0x2026]); // ASCII + 몇 가지 기호

type Glyph = [dw: number, w: number, h: number, xo: number, yo: number, hex: string];
interface Parsed { cap: number; glyphs: Map<number, Glyph> }

const cache = new Map<number, Parsed>();

function parseBdf(file: string): Parsed {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const glyphs = new Map<number, Glyph>();
  let cap = 0;
  let enc = -1, dw = 0, w = 0, h = 0, xo = 0, yo = 0, rows: string[] | null = null;
  for (const line of lines) {
    if (rows) {
      if (line === 'ENDCHAR') { if (enc >= 0) glyphs.set(enc, [dw, w, h, xo, yo, rows.join('')]); rows = null; }
      else rows.push(line.trim());
      continue;
    }
    if (line.startsWith('CAP_HEIGHT')) cap = parseInt(line.split(' ')[1], 10);
    else if (line.startsWith('ENCODING')) enc = parseInt(line.split(' ')[1], 10);
    else if (line.startsWith('DWIDTH')) dw = parseInt(line.split(' ')[1], 10);
    else if (line.startsWith('BBX')) [w, h, xo, yo] = line.split(' ').slice(1).map((n) => parseInt(n, 10));
    else if (line === 'BITMAP') rows = [];
  }
  return { cap, glyphs };
}

function load(size: number, root: string): Parsed {
  let p = cache.get(size);
  if (!p) { p = parseBdf(path.join(root, 'node_modules/galmuri/dist', `Galmuri${size}.bdf`)); cache.set(size, p); }
  return p;
}

function walk(dir: string, out: string[]): void {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out);
    else if (/\.(ts|tsx|html)$/.test(e.name)) out.push(f);
  }
}

/** 플레이어가 이름에 쓸 수 있도록 KS X 1001 완성형 한글 2350자는 항상 포함한다 (크기 9/11/14) */
function ksx1001(): number[] {
  const dec = new TextDecoder('euc-kr');
  const out: number[] = [];
  for (let hi = 0xb0; hi <= 0xc8; hi++) {
    for (let lo = 0xa1; lo <= 0xfe; lo++) {
      const ch = dec.decode(new Uint8Array([hi, lo]));
      if (ch.length === 1 && ch >= '\uac00' && ch <= '\ud7a3') out.push(ch.codePointAt(0)!);
    }
  }
  // IME로 조합하는 도중에는 'ㅎ', 'ㅏ' 같은 낱자(호환 자모)가 그대로 보이므로 이것도 항상 포함한다
  for (let cp = 0x3131; cp <= 0x318e; cp++) out.push(cp);
  return out;
}
const HANGUL_NAME_SIZES = new Set([9, 11, 14]);

function usedChars(root: string): number[] {
  const files: string[] = [];
  walk(path.join(root, 'src'), files);
  const set = new Set<number>(ALWAYS);
  for (const f of files) for (const ch of fs.readFileSync(f, 'utf8')) { const cp = ch.codePointAt(0)!; if (cp >= 32) set.add(cp); }
  return [...set].sort((a, b) => a - b);
}

export function fontSubsetPlugin(): Plugin {
  let root = process.cwd();
  let lastKey = '';
  return {
    name: 'galmuri-subset',
    configResolved(c) { root = c.root; },
    resolveId(id) { return id === VIRTUAL_ID ? RESOLVED_ID : null; },
    load(id) {
      if (id !== RESOLVED_ID) return null;
      const chars = usedChars(root);
      lastKey = chars.join(',');
      const out: Record<number, { cap: number; glyphs: Record<number, Glyph> }> = {};
      for (const size of SIZES) {
        const p = load(size, root);
        const glyphs: Record<number, Glyph> = {};
        for (const cp of chars) { const g = p.glyphs.get(cp); if (g) glyphs[cp] = g; }
        if (HANGUL_NAME_SIZES.has(size)) for (const cp of ksx1001()) { const g = p.glyphs.get(cp); if (g) glyphs[cp] = g; }
        out[size] = { cap: p.cap, glyphs };
      }
      return `export default ${JSON.stringify(out)};`;
    },
    configureServer(server: ViteDevServer) {
      const onChange = (file: string): void => {
        if (!/[\\/]src[\\/].*\.(ts|tsx)$/.test(file)) return;
        if (usedChars(root).join(',') === lastKey) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED_ID);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('change', onChange);
      server.watcher.on('add', onChange);
    },
  };
}
