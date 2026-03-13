import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react';

const config = defineConfig({
  globalCss: {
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
          panel: { value: '#1D1921' }, // Main Background
          input: { value: '#1A1419' }, // Secondary Background
          dropdown: { value: '#1A1419' }, // Secondary Background
        },
        text: {
          primary: { value: '#D2C7E1' }, // Primary Text
          muted: { value: '#7A6483' }, // Muted Text
          mutedLighter: { value: '{colors.gray.500}' }, // Keeping fallback for lighter
          mutedDarker: { value: '{colors.gray.600}' }, // Keeping fallback for darker
        },
        border: {
          default: { value: '#7A6483' }, // Using muted text color for borders
          subtle: { value: 'rgba(122, 100, 131, 0.4)' }, // Muted text color with opacity
        },
        brand: {
          primary: { value: '#F888B5' }, // Primary Accent (Pink)
          hover: { value: '#BAA4ED' }, // Secondary Accent (Lavender)
          transparent: { value: 'rgba(248, 136, 181, 0.1)' }, // Primary Accent with opacity
        },
        status: {
          success: {
            text: { value: '#96D0BB' }, // Success/Strings (Mint)
            bg: { value: 'rgba(150, 208, 187, 0.1)' },
            border: { value: 'rgba(150, 208, 187, 0.3)' },
          },
          error: {
            text: { value: '#F85149' }, // Error (Red)
            bg: { value: 'rgba(248, 81, 73, 0.1)' },
            border: { value: 'rgba(248, 81, 73, 0.3)' },
          },
        },
        action: {
          ghostHover: { value: 'rgba(255, 255, 255, 0.05)' },
        },
      },
    },
  },
});

export const system = createSystem(defaultConfig, config);
