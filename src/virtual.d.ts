declare module 'virtual:galmuri-subset' {
  /** [advance, w, h, xoff, yoff, hex 비트맵 행들] */
  type Glyph = [number, number, number, number, number, string];
  const data: Record<number, { cap: number; glyphs: Record<number, Glyph> }>;
  export default data;
}

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }
