#!/usr/bin/env node

/**
 * Fully Automated GitLab CI/CD Variable Setup
 *
 * Zero manual input required. Run:
 *   node setup-gitlab-ci-vars.js
 *
 * What it does:
 *   1. Reads GitLab credentials from ~/.cursor/mcp.json (auto-detected)
 *   2. Discovers the project ID via GitLab API using the known project path
 *   3. Reads .env file (falls back to env.example.txt for variable structure)
 *   4. Classifies every variable as SECRET or CONFIG
 *   5. Pushes all variables to GitLab CI/CD via the API
 *
 * Flags:
 *   --dry-run   Preview classification without pushing
 *   --force     Overwrite existing variables
 */

const https = require('https');
const http = require('http');
const path = require('path');
const fs = require('fs');
const os = require('os');

// ---------------------------------------------------------------------------
// AUTO-DETECTED CONFIGURATION
// ---------------------------------------------------------------------------

const KNOWN_GITLAB_INSTANCES = [
  { url: 'https://git.myonsitehealthcare.com', label: 'production' },
  { url: 'https://stagegit.myonsitehealthcare.com', label: 'staging' },
];

const KNOWN_PROJECT_PATH = 'myonsite/social-media-automation';
const ENV_FILE_CANDIDATES = [
  path.join(__dirname, '.env'),
  path.join(__dirname, 'env'),
];
const ENV_EXAMPLE_FILE = path.join(__dirname, 'env.example.txt');
const MCP_CONFIG_PATH = path.join(os.homedir(), '.cursor', 'mcp.json');
const DRY_RUN = process.argv.includes('--dry-run');
const FORCE = process.argv.includes('--force');

// ---------------------------------------------------------------------------
// SECRET vs CONFIG CLASSIFICATION
// ---------------------------------------------------------------------------

const SECRET_VARIABLES = new Set([
  'INTERNAL_API_KEY',
  'OPENAI_API_KEY',
  'FREEPIK_API_KEY',
  'CLAUDE_API_KEY',
  'PERPLEXITY_API_KEY',
  'SERPAPI_KEY',
  'NEWS_API_KEY',
  'BANNERBEAR_API_KEY',
  'BANNERBEAR_PROJECT_API_KEY',
  'BANNERBEAR_BLOG_PROJECT_API_KEY',
  'BANNERBEAR_SOCIAL_PROJECT_API_KEY',
  'INSTAGRAM_ACCESS_TOKEN',
  'INSTAGRAM_APP_SECRET',
  'FACEBOOK_APP_SECRET',
  'FACEBOOK_PAGE_ACCESS_TOKEN',
  'TWITTER_API_KEY',
  'TWITTER_API_SECRET',
  'TWITTER_ACCESS_TOKEN',
  'TWITTER_ACCESS_TOKEN_SECRET',
  'TWITTER_BEARER_TOKEN',
  'LINKEDIN_CLIENT_SECRET',
  'LINKEDIN_ACCESS_TOKEN',
  'WORDPRESS_APP_PASSWORD',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'GOOGLE_APPLICATION_CREDENTIALS',
]);

const PLACEHOLDER_PATTERNS = [
  /^your[_-]/i,
  /^sk-your/i,
  /^FPSX_your/i,
  /^glpat-X/,
  /^<.*>$/,
  /^xxx/i,
  /^AKIA\.{3}/,
  /here$/i,
];

// ---------------------------------------------------------------------------
// STEP 1: Auto-detect GitLab credentials from mcp.json
// ---------------------------------------------------------------------------

function detectGitlabCredentials() {
  log('STEP 1', 'Detecting GitLab credentials from mcp.json...');

  if (!fs.existsSync(MCP_CONFIG_PATH)) {
    fatal(`mcp.json not found at ${MCP_CONFIG_PATH}`);
  }

  const raw = fs.readFileSync(MCP_CONFIG_PATH, 'utf-8');
  let config;
  try {
    config = JSON.parse(raw);
  } catch {
    fatal('Failed to parse mcp.json — check for syntax errors');
  }

  const servers = config.mcpServers || {};
  const candidates = [];

  for (const [name, server] of Object.entries(servers)) {
    const env = server.env || {};
    let token = env.GITLAB_TOKEN || env.GITLAB_PERSONAL_ACCESS_TOKEN || '';
    let url = env.GITLAB_API_URL || env.GITLAB_URL || '';

    // Detect swapped values (token in URL field, URL in token field)
    if (url && !url.startsWith('http') && token && token.startsWith('http')) {
      log('FIX', `Swapped token/URL detected in "${name}" — auto-correcting`);
      const temp = url;
      url = token;
      token = temp;
    }

    // Clean URL — remove trailing slashes and /api/v4 suffix
    url = url.replace(/\/+$/, '').replace(/\/api\/v[0-9]+$/, '');

    // Skip entries with obvious placeholder values
    const isPlaceholder = (val) => /^(glpat-X+|your[_-]|xxx|placeholder|changeme)/i.test(val) || val.length < 6;
    if (token && url && !isPlaceholder(token) && url.startsWith('http')) {
      candidates.push({ name, token, url });
    } else if (token && url) {
      log('INFO', `Skipping "${name}" — placeholder or invalid credentials`);
    }
  }

  if (candidates.length === 0) {
    fatal('No valid GitLab credentials found in mcp.json');
  }

  // Prefer the instance matching known production URL
  const production = candidates.find(c =>
    KNOWN_GITLAB_INSTANCES.some(ki => ki.url === c.url && ki.label === 'production')
  );
  const chosen = production || candidates[0];

  log('OK', `Using GitLab server "${chosen.name}"`);
  log('OK', `API URL: ${chosen.url}`);
  log('OK', `Token: ${chosen.token.substring(0, 4)}...${chosen.token.slice(-4)}`);

  return { token: chosen.token, apiUrl: `${chosen.url}/api/v4` };
}

// ---------------------------------------------------------------------------
// STEP 2: Discover project ID from GitLab API
// ---------------------------------------------------------------------------

async function discoverProjectId(apiUrl, token) {
  log('STEP 2', `Discovering project ID for "${KNOWN_PROJECT_PATH}"...`);

  const encodedPath = encodeURIComponent(KNOWN_PROJECT_PATH);

  // Method 1: Direct lookup by path
  try {
    const res = await gitlabGet(`${apiUrl}/projects/${encodedPath}`, token);
    if (res.status === 200 && res.data.id) {
      log('OK', `Found project: "${res.data.name_with_namespace}" (ID: ${res.data.id})`);
      return res.data.id;
    }
  } catch (e) {
    log('WARN', `Direct lookup failed: ${e.message}`);
  }

  // Method 2: Search by name
  try {
    const res = await gitlabGet(
      `${apiUrl}/projects?search=social-media-automation&owned=true&per_page=10`,
      token
    );
    if (res.status === 200 && Array.isArray(res.data) && res.data.length > 0) {
      const match = res.data.find(p => p.path_with_namespace === KNOWN_PROJECT_PATH) || res.data[0];
      log('OK', `Found project via search: "${match.name_with_namespace}" (ID: ${match.id})`);
      return match.id;
    }
  } catch (e) {
    log('WARN', `Search failed: ${e.message}`);
  }

  // Method 3: List all accessible projects
  try {
    const res = await gitlabGet(`${apiUrl}/projects?membership=true&per_page=50`, token);
    if (res.status === 200 && Array.isArray(res.data) && res.data.length > 0) {
      const match = res.data.find(p =>
        p.path_with_namespace.includes('social-media-automation')
      );
      if (match) {
        log('OK', `Found project in membership list: "${match.name_with_namespace}" (ID: ${match.id})`);
        return match.id;
      }
      log('INFO', 'Accessible projects:');
      res.data.slice(0, 10).forEach(p => log('INFO', `  - ${p.path_with_namespace} (ID: ${p.id})`));
    }
  } catch (e) {
    log('WARN', `Membership list failed: ${e.message}`);
  }

  fatal(
    'Could not auto-discover project ID.\n' +
    '  Ensure you are on the company network/VPN and your token has "api" scope.\n' +
    '  Or set manually: GITLAB_PROJECT_ID=42 node setup-gitlab-ci-vars.js'
  );
}

// ---------------------------------------------------------------------------
// STEP 3: Parse .env file
// ---------------------------------------------------------------------------

function parseEnvFile() {
  log('STEP 3', 'Parsing environment variables...');

  let filePath;
  const foundEnv = ENV_FILE_CANDIDATES.find(f => fs.existsSync(f));
  if (foundEnv) {
    filePath = foundEnv;
    log('OK', `Reading from ${path.basename(foundEnv)}`);
  } else if (fs.existsSync(ENV_EXAMPLE_FILE)) {
    filePath = ENV_EXAMPLE_FILE;
    log('WARN', '.env not found — reading from env.example.txt (placeholders will be skipped)');
  } else {
    fatal('No .env or env file found in blog-generator/');
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const variables = [];
  let skippedEmpty = 0;
  let skippedPlaceholder = 0;

  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;

    const key = trimmed.substring(0, eqIndex).trim();
    const value = trimmed.substring(eqIndex + 1).trim();

    if (!value) {
      skippedEmpty++;
      continue;
    }

    if (PLACEHOLDER_PATTERNS.some(p => p.test(value))) {
      skippedPlaceholder++;
      continue;
    }

    const isSecret = SECRET_VARIABLES.has(key);

    variables.push({
      key,
      value,
      masked: isSecret,
      protected: isSecret,
      classification: isSecret ? 'SECRET' : 'CONFIG',
    });
  }

  log('OK', `Found ${variables.length} variables with real values`);
  if (skippedEmpty > 0) log('INFO', `Skipped ${skippedEmpty} empty variables`);
  if (skippedPlaceholder > 0) log('INFO', `Skipped ${skippedPlaceholder} placeholder variables`);

  return variables;
}

// ---------------------------------------------------------------------------
// STEP 4: Push variables to GitLab
// ---------------------------------------------------------------------------

async function pushVariables(apiUrl, token, projectId, variables) {
  log('STEP 4', `Pushing ${variables.length} variables to GitLab project ${projectId}...`);

  const secrets = variables.filter(v => v.classification === 'SECRET');
  const configs = variables.filter(v => v.classification === 'CONFIG');

  console.log('');
  console.log(`  SECRET (masked + protected): ${secrets.length}`);
  secrets.forEach(v => {
    const preview = v.value.length > 8
      ? v.value.substring(0, 4) + '****' + v.value.slice(-3)
      : '********';
    console.log(`    [SECRET]  ${v.key} = ${preview}`);
  });

  console.log(`  CONFIG (visible):            ${configs.length}`);
  configs.forEach(v => {
    const display = v.value.length > 50 ? v.value.substring(0, 47) + '...' : v.value;
    console.log(`    [CONFIG]  ${v.key} = ${display}`);
  });
  console.log('');

  if (DRY_RUN) {
    log('DRY-RUN', 'No changes made. Remove --dry-run to push.');
    return;
  }

  const encodedProject = encodeURIComponent(projectId);
  let created = 0, updated = 0, failed = 0, skipped = 0;

  for (const v of variables) {
    const body = {
      key: v.key,
      value: v.value,
      variable_type: 'env_var',
      protected: v.protected,
      masked: v.masked,
    };

    try {
      // Try create
      const createRes = await gitlabPost(
        `${apiUrl}/projects/${encodedProject}/variables`,
        token,
        body
      );

      if (createRes.status === 201) {
        created++;
        console.log(`    [CREATED]  ${v.classification.padEnd(6)} ${v.key}`);
        continue;
      }

      // Already exists
      if (createRes.status === 400 || createRes.status === 409) {
        if (!FORCE) {
          skipped++;
          console.log(`    [EXISTS]   ${v.classification.padEnd(6)} ${v.key} (use --force to overwrite)`);
          continue;
        }

        const encodedKey = encodeURIComponent(v.key);
        const updateRes = await gitlabPut(
          `${apiUrl}/projects/${encodedProject}/variables/${encodedKey}`,
          token,
          body
        );

        if (updateRes.status === 200) {
          updated++;
          console.log(`    [UPDATED]  ${v.classification.padEnd(6)} ${v.key}`);
        } else {
          failed++;
          console.log(`    [FAIL]     ${v.key} — HTTP ${updateRes.status}`);
        }
        continue;
      }

      // Masking failure — GitLab rejects mask if value doesn't meet pattern requirements
      if (createRes.status === 422 && v.masked) {
        body.masked = false;
        const retryRes = await gitlabPost(
          `${apiUrl}/projects/${encodedProject}/variables`,
          token,
          body
        );
        if (retryRes.status === 201) {
          created++;
          console.log(`    [CREATED]  ${v.classification.padEnd(6)} ${v.key} (mask not supported for this value)`);
        } else if (retryRes.status === 400 || retryRes.status === 409) {
          skipped++;
          console.log(`    [EXISTS]   ${v.classification.padEnd(6)} ${v.key}`);
        } else {
          failed++;
          console.log(`    [FAIL]     ${v.key} — HTTP ${retryRes.status}`);
        }
        continue;
      }

      failed++;
      const errMsg = typeof createRes.data === 'object' ? JSON.stringify(createRes.data) : createRes.data;
      console.log(`    [FAIL]     ${v.key} — HTTP ${createRes.status}: ${errMsg}`);

    } catch (err) {
      failed++;
      console.log(`    [FAIL]     ${v.key} — ${err.message}`);
    }
  }

  console.log('');
  console.log('  =========================================================');
  console.log(`  Result: ${created} created | ${updated} updated | ${skipped} skipped | ${failed} failed`);
  console.log('  =========================================================');
}

// ---------------------------------------------------------------------------
// HTTP HELPERS
// ---------------------------------------------------------------------------

function gitlabGet(fullUrl, token) {
  return request('GET', fullUrl, token, null);
}

function gitlabPost(fullUrl, token, body) {
  return request('POST', fullUrl, token, body);
}

function gitlabPut(fullUrl, token, body) {
  return request('PUT', fullUrl, token, body);
}

function request(method, fullUrl, token, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(fullUrl);
    const transport = url.protocol === 'https:' ? https : http;
    const bodyStr = body ? JSON.stringify(body) : null;

    const options = {
      hostname: url.hostname,
      port: url.port || (url.protocol === 'https:' ? 443 : 80),
      path: url.pathname + url.search,
      method,
      headers: {
        'PRIVATE-TOKEN': token,
        'Content-Type': 'application/json',
      },
      rejectUnauthorized: false,
      timeout: 15000,
    };

    if (bodyStr) options.headers['Content-Length'] = Buffer.byteLength(bodyStr);

    const req = transport.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: JSON.parse(data || '{}') }); }
        catch { resolve({ status: res.statusCode, data }); }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('Request timed out — is VPN connected?')));
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

// ---------------------------------------------------------------------------
// LOGGING
// ---------------------------------------------------------------------------

function log(tag, msg) {
  const colors = {
    'STEP 1': '\x1b[36m', 'STEP 2': '\x1b[36m', 'STEP 3': '\x1b[36m', 'STEP 4': '\x1b[36m',
    'OK': '\x1b[32m', 'WARN': '\x1b[33m', 'INFO': '\x1b[90m',
    'FIX': '\x1b[35m', 'DRY-RUN': '\x1b[33m',
  };
  const color = colors[tag] || '\x1b[0m';
  console.log(`  ${color}[${tag}]\x1b[0m ${msg}`);
}

function fatal(msg) {
  console.error(`\n  \x1b[31m[ERROR]\x1b[0m ${msg}\n`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// MAIN
// ---------------------------------------------------------------------------

async function main() {
  console.log('');
  console.log('  ===========================================================');
  console.log('   GitLab CI/CD Variable Setup — Fully Automated');
  console.log('  ===========================================================');
  console.log('');

  // Allow manual override via env vars
  let apiUrl, token, projectId;

  if (process.env.GITLAB_PROJECT_ID && process.env.GITLAB_TOKEN) {
    token = process.env.GITLAB_TOKEN;
    apiUrl = (process.env.GITLAB_API_URL || 'https://git.myonsitehealthcare.com').replace(/\/api\/v[0-9]+$/, '') + '/api/v4';
    projectId = process.env.GITLAB_PROJECT_ID;
    log('OK', 'Using credentials from environment variables');
  } else {
    const creds = detectGitlabCredentials();
    apiUrl = creds.apiUrl;
    token = creds.token;
    projectId = await discoverProjectId(apiUrl, token);
  }

  const variables = parseEnvFile();

  if (variables.length === 0) {
    fatal('No variables with real values found. Fill in your .env file first.');
  }

  await pushVariables(apiUrl, token, projectId, variables);
}

main().catch(err => {
  fatal(err.message);
});
