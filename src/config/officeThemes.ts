export const OFFICE_THEMES = [
  { id: 'default', label: '기본 사무실', detail: '흐린 하늘과 차분한 통창', price: 0 },
  { id: 'sunset', label: '햇빛과 노을', detail: '따뜻한 노을과 꽃이 핀 거리', price: 80_000 },
  { id: 'magic', label: '마법의 밤', detail: '별빛과 보랏빛 마법 장식', price: 120_000 },
  { id: 'christmas', label: '크리스마스', detail: '눈 내리는 마을과 연말 장식', price: 150_000 },
] as const;

export type OfficeThemeId = typeof OFFICE_THEMES[number]['id'];

export function isOfficeThemeId(value: unknown): value is OfficeThemeId {
  return OFFICE_THEMES.some(({ id }) => id === value);
}
