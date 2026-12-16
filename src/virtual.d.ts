declare module 'virtual:galmuri-subset' {
  /** [advance, w, h, xoff, yoff, hex 비트맵 행들] */
  type Glyph = [number, number, number, number, number, string];
  const data: Record<number, { cap: number; glyphs: Record<number, Glyph> }>;
  export default data;
}
