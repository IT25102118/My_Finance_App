import { create } from 'zustand';
import type { AppLanguage, ThemeMode } from '@/types/finance';
import i18n from '@/i18n';

interface UIState {
  theme: ThemeMode;
  language: AppLanguage;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setLanguage: (lang: AppLanguage) => void;
  toggleLanguage: () => void;
}

function readTheme(): ThemeMode {
  if (typeof window === 'undefined' || typeof localStorage?.getItem !== 'function') return 'dark';
  const stored = localStorage.getItem('mf_theme');
  if (stored === 'light' || stored === 'dark') return stored;
  return 'dark';
}

function applyTheme(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#101C19' : '#F4F8F6');
  }
}

function readLanguage(): AppLanguage {
  if (typeof window === 'undefined' || typeof localStorage?.getItem !== 'function') return 'en';
  return localStorage.getItem('mf_language') === 'si' ? 'si' : 'en';
}

const initialTheme = readTheme();
applyTheme(initialTheme);

export const useUIStore = create<UIState>((set, get) => ({
  theme: initialTheme,
  language: readLanguage(),
  setTheme: (theme) => {
    localStorage.setItem('mf_theme', theme);
    applyTheme(theme);
    set({ theme });
  },
  toggleTheme: () => {
    const next: ThemeMode = get().theme === 'dark' ? 'light' : 'dark';
    get().setTheme(next);
  },
  setLanguage: (language) => {
    localStorage.setItem('mf_language', language);
    void i18n.changeLanguage(language);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language === 'si' ? 'si-LK' : 'en-LK';
    }
    set({ language });
  },
  toggleLanguage: () => {
    get().setLanguage(get().language === 'en' ? 'si' : 'en');
  },
}));
