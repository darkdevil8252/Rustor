/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        primary: 'var(--bg-primary)',
        secondary: 'var(--bg-secondary)',
        tertiary: 'var(--bg-tertiary)',
        foreground: {
          DEFAULT: 'var(--fg-primary)',
          secondary: 'var(--fg-secondary)',
          muted: 'var(--fg-muted)',
        },
        accent: {
          blue: 'var(--accent-blue)',
          'blue-hover': 'var(--accent-blue-hover)',
        },
        border: 'var(--border-color)',
        'border-focus': 'var(--border-focus)',
        error: 'var(--error-color)',
        warning: 'var(--warning-color)',
        success: 'var(--success-color)',
        panel: 'var(--bg-panel)',
        'status-bar': 'var(--bg-status-bar)',
        'status-bar-foreground': 'var(--fg-status-bar)',
        'tab-active': 'var(--bg-tab-active)',
        'tab-inactive': 'var(--bg-tab-inactive)',
        'tab-active-border': 'var(--border-tab-active)',
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}