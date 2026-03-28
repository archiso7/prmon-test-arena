/**
 * Theme management module for dark mode support
 */

const THEME_KEY = 'prmon-theme-preference';
const DARK = 'dark';
const LIGHT = 'light';

// Detect system preference
function getSystemPreference() {
  if (typeof window === 'undefined') return LIGHT;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? DARK : LIGHT;
}

// Get stored preference or fall back to system
function getStoredTheme() {
  try {
    return localStorage.getItem(THEME_KEY) || getSystemPreference();
  } catch {
    return LIGHT;
  }
}

// Apply theme to document
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  document.body.className = theme;

  // Update meta theme-color for mobile browsers
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.content = theme === DARK ? '#0d1117' : '#ffffff';
  }
}

// Save theme preference
function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // localStorage unavailable, silently fail
  }
}

// Toggle between light and dark
function toggleTheme() {
  const current = getStoredTheme();
  const next = current === DARK ? LIGHT : DARK;
  applyTheme(next);
  saveTheme(next);
  return next;
}

// Initialize theme on page load
function initTheme() {
  const theme = getStoredTheme();
  applyTheme(theme);

  // Listen for system preference changes
  if (typeof window !== 'undefined') {
    window.matchMedia('(prefers-color-scheme: dark)')
      .addEventListener('change', (e) => {
        if (!localStorage.getItem(THEME_KEY)) {
          applyTheme(e.matches ? DARK : LIGHT);
        }
      });
  }

  return theme;
}

module.exports = {
  DARK,
  LIGHT,
  getSystemPreference,
  getStoredTheme,
  applyTheme,
  saveTheme,
  toggleTheme,
  initTheme,
};
