import { describe, expect, it } from 'vitest';
import { defaultHomeTheme, homeThemePresets, homeThemeStyle, parseHomeTheme } from '../src/services/home-theme';

describe('public homepage appearance', () => {
  it('accepts only complete hex palettes with a valid mode', () => {
    expect(parseHomeTheme(defaultHomeTheme)).toEqual(defaultHomeTheme);
    expect(parseHomeTheme({ background: '#000000', accent: '#ABCDEF', mode: 'dark' }))
      .toEqual({ background: '#000000', accent: '#abcdef', mode: 'dark' });
    expect(parseHomeTheme({ background: 'red; color: blue', accent: '#ffffff', mode: 'light' })).toBeNull();
    expect(parseHomeTheme({ background: '#ffffff', accent: '#000000', mode: 'system' })).toBeNull();
  });

  it('provides light and dark surfaces for every template and extreme custom colors', () => {
    for (const theme of [...homeThemePresets, { background: '#000000', accent: '#ffffff', mode: 'light' as const }]) {
      const style = homeThemeStyle(theme) as Record<string, string>;
      for (const key of ['--theme-page-light', '--theme-page-dark', '--theme-accent-light', '--theme-accent-dark']) {
        expect(style[key]).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });
});
