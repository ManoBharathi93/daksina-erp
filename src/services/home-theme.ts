import type { CSSProperties } from 'react';

export type HomeMode = 'light' | 'dark';
export type HomeTheme = { background: string; accent: string; mode: HomeMode };

export const homeThemePresets = [
  { name: 'Bright white', background: '#ffffff', accent: '#bc2229', mode: 'light' },
  { name: 'Champagne', background: '#f4eee2', accent: '#a63335', mode: 'light' },
  { name: 'Steel blue', background: '#e6edf3', accent: '#a32631', mode: 'light' },
  { name: 'Sage', background: '#e8eee7', accent: '#a72c34', mode: 'light' },
  { name: 'Sandstone', background: '#f1e6d9', accent: '#9b3d30', mode: 'light' },
  { name: 'Lavender grey', background: '#eae8f0', accent: '#a02b47', mode: 'light' },
  { name: 'Midnight navy', background: '#142331', accent: '#e56a65', mode: 'dark' },
  { name: 'Graphite', background: '#242629', accent: '#e76a70', mode: 'dark' },
] as const;

export const defaultHomeTheme: HomeTheme = { background: '#ffffff', accent: '#bc2229', mode: 'light' };
const hexColor = /^#[0-9a-fA-F]{6}$/;

export function parseHomeTheme(value: unknown): HomeTheme | null {
  if (!value || typeof value !== 'object') return null;
  const input = value as Record<string, unknown>;
  if (typeof input.background !== 'string' || !hexColor.test(input.background) ||
      typeof input.accent !== 'string' || !hexColor.test(input.accent) ||
      (input.mode !== 'light' && input.mode !== 'dark')) return null;
  return { background: input.background.toLowerCase(), accent: input.accent.toLowerCase(), mode: input.mode };
}

export function homeThemeStyle(theme: HomeTheme): CSSProperties {
  const mix = (hex: string, target: string, weight: number) => {
    const rgb = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
    const to = [1, 3, 5].map(index => parseInt(target.slice(index, index + 2), 16));
    return `#${rgb.map((value, index) => Math.round(value * (1 - weight) + to[index] * weight).toString(16).padStart(2, '0')).join('')}`;
  };
  const luminance = (hex: string) => {
    const channels = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255);
    const [r, g, b] = channels.map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return .2126 * r + .7152 * g + .0722 * b;
  };
  let lightPage = theme.background;
  let darkPage = theme.background;
  while (luminance(lightPage) < .78) lightPage = mix(lightPage, '#ffffff', .25);
  while (luminance(darkPage) > .035) darkPage = mix(darkPage, '#111820', .25);
  let lightAccent = theme.accent;
  let darkAccent = theme.accent;
  while ((luminance(lightPage) + .05) / (luminance(lightAccent) + .05) < 4.5) lightAccent = mix(lightAccent, '#111820', .18);
  while ((luminance(darkAccent) + .05) / (luminance(darkPage) + .05) < 4.5) darkAccent = mix(darkAccent, '#ffffff', .18);
  return {
    '--theme-bg': theme.background,
    '--theme-accent': theme.accent,
    '--theme-page-light': lightPage,
    '--theme-page-dark': darkPage,
    '--theme-accent-light': lightAccent,
    '--theme-accent-dark': darkAccent,
  } as CSSProperties;
}
