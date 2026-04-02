import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react';

const config = defineConfig({
  globalCss: {
    html: {
      bg: 'surface.input',
      color: 'text.primary',
    },
    body: {
      bg: 'surface.input',
      color: 'text.primary',
    },
    button: {
      padding: 5,
    },
  },
  theme: {
    tokens: {
      colors: {
        brand: {
          50: { value: '#e0f4ff' },
          100: { value: '#b3e1fd' },
          200: { value: '#80ccfa' },
          300: { value: '#4db7f7' },
          400: { value: '#38bdf8' },
          500: { value: '#0ea5e9' },
          600: { value: '#0284c7' },
          700: { value: '#0369a1' },
          800: { value: '#075985' },
          900: { value: '#0c4a6e' },
        },
      },
      fonts: {
        heading: { value: '"Inter", sans-serif' },
        body: { value: '"Inter", sans-serif' },
      },
    },
    semanticTokens: {
      colors: {
        surface: {
          panel: { value: { _light: '#ffffff', _dark: '#1D1921' } },
          input: { value: { _light: '#f4eef7', _dark: '#1A1419' } },
          dropdown: { value: { _light: '#ffffff', _dark: '#1A1419' } },
        },
        text: {
          primary: { value: { _light: '#231728', _dark: '#D2C7E1' } },
          muted: { value: { _light: '#715b7a', _dark: '#7A6483' } },
          mutedLighter: { value: { _light: '#8f7f98', _dark: '#a692b4' } },
          mutedDarker: { value: { _light: '#5d4c66', _dark: '#66506d' } },
        },
        border: {
          default: { value: { _light: 'rgba(113, 91, 122, 0.28)', _dark: '#7A6483' } },
          subtle: { value: { _light: 'rgba(113, 91, 122, 0.18)', _dark: 'rgba(122, 100, 131, 0.4)' } },
        },
        brand: {
          primary: { value: '#F888B5' },
          hover: { value: '#BAA4ED' },
          transparent: { value: { _light: 'rgba(248, 136, 181, 0.18)', _dark: 'rgba(248, 136, 181, 0.1)' } },
        },
        status: {
          success: {
            text: { value: { _light: '#1d6b51', _dark: '#96D0BB' } },
            bg: { value: { _light: 'rgba(150, 208, 187, 0.16)', _dark: 'rgba(150, 208, 187, 0.1)' } },
            border: { value: { _light: 'rgba(29, 107, 81, 0.22)', _dark: 'rgba(150, 208, 187, 0.3)' } },
          },
          error: {
            text: { value: { _light: '#b42318', _dark: '#F85149' } },
            bg: { value: { _light: 'rgba(248, 81, 73, 0.12)', _dark: 'rgba(248, 81, 73, 0.1)' } },
            border: { value: { _light: 'rgba(180, 35, 24, 0.22)', _dark: 'rgba(248, 81, 73, 0.3)' } },
          },
        },
        action: {
          ghostHover: { value: { _light: 'rgba(113, 91, 122, 0.08)', _dark: 'rgba(255, 255, 255, 0.05)' } },
        },
      },
    },
  },
});

export const system = createSystem(defaultConfig, config);
