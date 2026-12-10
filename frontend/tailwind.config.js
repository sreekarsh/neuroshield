import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import forms from '@tailwindcss/forms'

const __dirname = dirname(fileURLToPath(import.meta.url))

export default {
  content: [
    join(__dirname, './src/**/*.{js,ts,jsx,tsx}'),
  ],
  theme: {
    extend: {
      colors: {
        background: '#080D18',
        foreground: '#F1F5F9',
        card: '#111827',
        border: '#1E293B',
        primary: '#22D3EE',
        secondary: '#8B5CF6',
        success: '#10B981',
        warning: '#F59E0B',
        critical: '#EF4444',
        destructive: '#EF4444',
        sidebar: '#0B1120',
        muted: '#1E293B',
        'muted-foreground': '#94A3B8',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Space Grotesk', 'Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      animation: {
        'spin-slow': 'spin 3s linear infinite',
        'pulse-glow': 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'slide-in': 'slideIn 0.26s cubic-bezier(0.16, 1, 0.3, 1)',
        'fade-in': 'fadeIn 0.18s ease-out',
      },
      keyframes: {
        pulse: {
          '0%, 100%': { opacity: 1, transform: 'scale(1)' },
          '50%': { opacity: 0.5, transform: 'scale(1.05)' },
        },
        slideIn: {
          from: { transform: 'translateX(100%)' },
          to: { transform: 'translateX(0)' },
        },
        fadeIn: {
          from: { opacity: 0, transform: 'translateY(4px)' },
          to: { opacity: 1, transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [forms],
}
