import { OFFICE_THEMES, isOfficeThemeId, type OfficeThemeId } from '../config/officeThemes';
import type { GameState } from '../core/GameState';

export function ownsOfficeTheme(state: GameState, id: OfficeThemeId): boolean {
  return id === 'default' || state.ownedOfficeThemes.includes(id);
}

export function buyAndSelectOfficeTheme(state: GameState, id: OfficeThemeId): boolean {
  const theme = OFFICE_THEMES.find((theme) => theme.id === id);
  if (!theme) return false;
  if (!ownsOfficeTheme(state, id)) {
    if (state.money < theme.price) return false;
    state.money -= theme.price;
    state.ownedOfficeThemes.push(id);
  }
  state.officeTheme = id;
  return true;
}

export function restoreOfficeThemes(state: GameState): void {
  const owned = Array.isArray(state.ownedOfficeThemes) ? state.ownedOfficeThemes : [];
  state.ownedOfficeThemes = [...new Set(owned.filter(isOfficeThemeId))].filter((id) => id !== 'default');
  if (!isOfficeThemeId(state.officeTheme) || !ownsOfficeTheme(state, state.officeTheme)) {
    state.officeTheme = 'default';
  }
}
