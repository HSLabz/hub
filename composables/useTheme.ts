export type ThemeMode = 'dark' | 'light';

const THEME_COOKIE_NAME = 'sm_theme';
const THEME_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export function useTheme() {
  const themeCookie = useCookie<ThemeMode>(THEME_COOKIE_NAME, {
    default: () => 'light',
    path: '/',
    maxAge: THEME_COOKIE_MAX_AGE_SECONDS,
    sameSite: 'lax',
  });

  const theme = computed<ThemeMode>(() => (themeCookie.value === 'dark' ? 'dark' : 'light'));
  const isDark = computed<boolean>(() => theme.value === 'dark');

  function setTheme(mode: ThemeMode): void {
    themeCookie.value = mode;
  }

  function toggleTheme(): void {
    themeCookie.value = isDark.value ? 'light' : 'dark';
  }

  return {
    theme,
    isDark,
    setTheme,
    toggleTheme,
  };
}
