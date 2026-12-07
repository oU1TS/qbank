// scripts/build-env.js
// Injects environment variables into env-config.js for Netlify, GitHub Actions, and local builds.

const fs = require('fs');

const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || '').trim();
const gsheetId = (process.env.GSHEET_ID || '').trim();
const gsheetApiKey = (process.env.GSHEET_API_KEY || '').trim();
const gsheetRange = (process.env.GSHEET_RANGE || 'Form Responses 1!A2:T').trim();
const uploadApiUrl = (process.env.UPLOAD_API_URL || '').trim();

// Preserve existing local env-config.js when running locally without CI env vars
if (
  !supabaseUrl &&
  !supabaseAnonKey &&
  !gsheetId &&
  !uploadApiUrl &&
  fs.existsSync('env-config.js') &&
  !process.env.CI &&
  !process.env.NETLIFY &&
  !process.env.GITHUB_ACTIONS
) {
  console.log('[build-env] Existing local env-config.js detected and no CI variables provided. Preserving local credentials.');
  process.exit(0);
}

const content = `// oU1TS QBank Environment Configuration
// Automatically generated during build from deployment environment variables.
window.__ENV = {
  SUPABASE_URL: "${supabaseUrl}",
  SUPABASE_ANON_KEY: "${supabaseAnonKey}",
  GSHEET_ID: "${gsheetId}",
  GSHEET_API_KEY: "${gsheetApiKey}",
  GSHEET_RANGE: "${gsheetRange}",
  UPLOAD_API_URL: "${uploadApiUrl}"
};
`;

try {
  fs.writeFileSync('env-config.js', content, 'utf8');
  console.log('[build-env] Generated env-config.js.');
} catch (err) {
  console.error('[build-env] Failed to generate env-config.js:', err);
  process.exit(1);
}
