/**
 * auth-feishu.mjs
 * One-time OAuth flow to get a Feishu user_access_token.
 * Saves FEISHU_USER_ACCESS_TOKEN and FEISHU_REFRESH_TOKEN to .env.
 *
 * Usage: node skills/mindlift/scripts/auth-feishu.mjs
 *
 * Prerequisites:
 *   - Add http://localhost:3000/callback as redirect URI in Feishu app settings
 */

import { config } from 'dotenv';
import http from 'http';
import { readFile, writeFile } from 'fs/promises';
import { platform } from 'os';
import { exec } from 'child_process';

config();

const APP_ID = process.env.FEISHU_APP_ID;
const APP_SECRET = process.env.FEISHU_APP_SECRET;
const BASE_URL = (process.env.FEISHU_BASE_URL || 'https://open.feishu.cn').replace(/\/$/, '');
const REDIRECT_URI = 'http://localhost:3000/callback';

if (!APP_ID || !APP_SECRET) {
  console.error('FEISHU_APP_ID and FEISHU_APP_SECRET must be set in .env');
  process.exit(1);
}

const state = Math.random().toString(36).slice(2);
const authUrl = `${BASE_URL}/open-apis/authen/v1/index?redirect_uri=${encodeURIComponent(REDIRECT_URI)}&app_id=${APP_ID}&state=${state}`;

console.log('\nFeishu OAuth Authorization\n');
console.log('Opening browser... If it doesn\'t open, paste this URL manually:\n');
console.log(authUrl + '\n');

// Cross-platform browser open
const os = platform();
if (os === 'win32') exec(`start "" "${authUrl}"`);
else if (os === 'darwin') exec(`open "${authUrl}"`);
else exec(`xdg-open "${authUrl}"`);

function upsertEnvVar(envContent, key, value) {
  const re = new RegExp(`^${key}=.*$`, 'm');
  if (re.test(envContent)) {
    return envContent.replace(re, `${key}=${value}`);
  }
  return envContent.trimEnd() + `\n${key}=${value}`;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:3000');
  if (url.pathname !== '/callback') return;

  const code = url.searchParams.get('code');
  const returnedState = url.searchParams.get('state');

  if (!code) { res.writeHead(400); res.end('Missing code parameter'); return; }
  if (returnedState !== state) { res.writeHead(400); res.end('State mismatch'); return; }

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end('<h2>Authorization successful! You can close this tab and return to your terminal.</h2>');
  server.close();

  console.log('Got authorization code, exchanging for token...');

  // Get app_access_token
  const appTokenRes = await fetch(`${BASE_URL}/open-apis/auth/v3/app_access_token/internal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app_id: APP_ID, app_secret: APP_SECRET }),
  });
  const appTokenData = await appTokenRes.json();
  const appToken = appTokenData.app_access_token;

  if (!appToken) {
    console.error('Failed to get app_access_token:', JSON.stringify(appTokenData, null, 2));
    process.exit(1);
  }

  // Exchange code for user_access_token
  const tokenRes = await fetch(`${BASE_URL}/open-apis/authen/v1/oidc/access_token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${appToken}`,
    },
    body: JSON.stringify({ grant_type: 'authorization_code', code }),
  });
  const tokenData = await tokenRes.json();

  if (!tokenData.data?.access_token) {
    console.error('Token exchange failed:', JSON.stringify(tokenData, null, 2));
    process.exit(1);
  }

  const userToken = tokenData.data.access_token;
  const refreshToken = tokenData.data.refresh_token;
  const expiresIn = tokenData.data.expires_in;
  const expiresAt = Math.floor(Date.now() / 1000) + expiresIn - 300; // 5-min buffer

  // Save all tokens to .env
  let envContent = await readFile('.env', 'utf-8').catch(() => '');
  envContent = upsertEnvVar(envContent, 'FEISHU_USER_ACCESS_TOKEN', userToken);
  if (refreshToken) {
    envContent = upsertEnvVar(envContent, 'FEISHU_USER_REFRESH_TOKEN', refreshToken);
  }
  envContent = upsertEnvVar(envContent, 'FEISHU_TOKEN_EXPIRES_AT', String(expiresAt));
  await writeFile('.env', envContent);

  console.log(`\nSuccess! Tokens saved to .env`);
  console.log(`  access_token expires in: ${expiresIn}s (~${Math.floor(expiresIn / 3600)}h)`);
  console.log(`  refresh_token valid for ~30 days (auto-refresh enabled)`);
  console.log('\nYou can now use /mindlift to capture knowledge.\n');
});

server.listen(3000, () => {
  console.log('Waiting for authorization (local server on port 3000)...');
});
