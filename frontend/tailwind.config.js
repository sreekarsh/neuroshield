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
        background: '#09090B',
        foreground: '#F4F4F5',
        card: '#111113',
        border: '#1F1F23',
        primary: '#3B82F6',
        secondary: '#6366F1',
        success: '#10B981',
        warning: '#F59E0B',
        critical: '#F43F5E',
        destructive: '#F43F5E',
        sidebar: '#0C0C0E',
        muted: '#18181B',
        'muted-foreground': '#A1A1AA',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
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
