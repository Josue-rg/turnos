/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F7F6F3',
        surface: '#FFFFFF',
        line: '#E8E7E2',
        ink: '#141414',
        'ink-soft': '#2F3437',
        muted: '#787774',
        pale: {
          red: '#FDEBEC',
          blue: '#E1F3FE',
          green: '#EDF3EC',
          yellow: '#FBF3DB',
        },
        tone: {
          red: '#9F2F2D',
          blue: '#1F6C9F',
          green: '#346538',
          yellow: '#956400',
        },
      },
      fontFamily: {
        serif: ['"Newsreader Variable"', 'Newsreader', 'Georgia', 'serif'],
        sans: [
          '"Instrument Sans Variable"',
          '"Instrument Sans"',
          '"Helvetica Neue"',
          'system-ui',
          'sans-serif',
        ],
        mono: ['"SF Mono"', '"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        card: '8px',
      },
    },
  },
  plugins: [],
};
