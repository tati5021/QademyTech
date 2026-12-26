import { useColorScheme } from 'react-native';

/** The brand's colours (packages/brand/tokens.css) and the site's dark theme (globals.css). */
const light = { bg: '#ffffff', subtle: '#f7f8f9', muted: '#eff1f3', text: '#16191d', secondary: '#5b616b', border: '#e1e4e8', strong: '#7f8691', primary: '#0d6b63', tint: '#eaf6f4', onPrimary: '#ffffff', danger: '#c1312a', success: '#1b7a3d' };
const dark: typeof light = { bg: '#121417', subtle: '#191c20', muted: '#23272d', text: '#e6e8eb', secondary: '#a8afb8', border: '#2f343b', strong: '#6e7680', primary: '#4fc1b3', tint: '#0f2a27', onPrimary: '#08332f', danger: '#f28b82', success: '#5cc983' };
export type Colors = typeof light;
export const useDark = () => useColorScheme() === 'dark';
export const useColors = (): Colors => (useDark() ? dark : light);
