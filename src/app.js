/**
 * PR-mon GO - Test Arena Application
 * This is a dummy app for generating realistic PR diffs.
 */

const { sanitizeInput, formatDate, deepMerge } = require('./utils');
const config = require('./config.json');

// Application state
let appState = {
  initialized: false,
  theme: 'light',
  user: null,
  searchHistory: [],
};

// Initialize the application
function init() {
  console.log('Initializing PR-mon Test Arena...');
  console.log('pls work');
  console.log('debug: app state ->', JSON.stringify(appState));

  appState.initialized = true;
  loadConfig();
  setupEventListeners();

  console.log('TODO: remove this before PR');
  console.log('App initialized successfully');
}

// Load configuration
function loadConfig() {
  appState.theme = config.defaultTheme || 'light';
  appState.maxResults = config.maxResults || 50;
  console.log('Config loaded:', config);
}

// Setup event listeners
function setupEventListeners() {
  // Search handler
  document.getElementById('search-input')?.addEventListener('input', (e) => {
    const query = sanitizeInput(e.target.value);
    if (query) {
      appState.searchHistory.push(query);
      performSearch(query);
    }
  });

  // Theme toggle
  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    toggleTheme();
  });
}

// Perform search
function performSearch(query) {
  console.log('Searching for:', query);
  const results = mockDatabase.filter(item =>
    item.name.toLowerCase().includes(query.toLowerCase())
  );
  renderResults(results);
}

// Toggle theme
function toggleTheme() {
  appState.theme = appState.theme === 'light' ? 'dark' : 'light';
  document.body.className = appState.theme;
  console.log('Theme toggled to:', appState.theme);
}

// Render search results
function renderResults(results) {
  const container = document.getElementById('results');
  if (!container) return;

  container.innerHTML = results.map(item => `
    <div class="result-card">
      <h3>${item.name}</h3>
      <p>${item.description}</p>
      <span class="badge">${item.type}</span>
    </div>
  `).join('');
}

// Mock database
const mockDatabase = [
  { name: 'Bulbasaur', description: 'A grass-type starter', type: 'grass' },
  { name: 'Charmander', description: 'A fire-type starter', type: 'fire' },
  { name: 'Squirtle', description: 'A water-type starter', type: 'water' },
  { name: 'Pikachu', description: 'The electric mouse', type: 'electric' },
  { name: 'Eevee', description: 'The evolution pokemon', type: 'normal' },
];

// Export for testing
module.exports = { init, performSearch, toggleTheme, appState };
