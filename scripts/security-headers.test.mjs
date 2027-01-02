import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const configPath = require.resolve('../next.config.js');

function loadConfig(env = {}) {
  const saved = {};
  for (const [key, value] of Object.entries(env)) {
    saved[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  delete require.cache[configPath];
  try {
    return require(configPath);
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    delete require.cache[configPath];
  }
}

async function getHeaders(env) {
  const config = loadConfig(env);
  const rules = await config.headers();
  assert.equal(rules.length, 1);
  assert.equal(rules[0].source, '/(.*)');
  return Object.fromEntries(rules[0].headers.map(h => [h.key, h.value]));
}

const baseEnv = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://project.supabase.co',
  NEXT_PUBLIC_LIVEKIT_SERVER_URL: 'wss://livekit.sikaschool.example',
  NEXT_PUBLIC_MERCURE_URL: 'https://mercure.sikaschool.example/.well-known/mercure',
};

function parseCsp(value) {
  return Object.fromEntries(
    value.split(';').map(part => {
      const [name, ...sources] = part.trim().split(/\s+/);
      return [name, sources.join(' ')];
    })
  );
}

test('security headers keep existing protections, add HSTS and report-only CSP', async () => {
  const headers = await getHeaders(baseEnv);

  assert.equal(headers['X-Frame-Options'], 'SAMEORIGIN');
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['Referrer-Policy'], 'origin-when-cross-origin');
  assert.equal(headers['Strict-Transport-Security'], 'max-age=31536000');
  assert.doesNotMatch(headers['Strict-Transport-Security'], /preload|includeSubDomains/i);

  assert.ok(headers['Content-Security-Policy-Report-Only']);
  assert.equal(headers['Content-Security-Policy'], undefined);
});

test('report-only CSP lists the sources the browser actually uses', async () => {
  const headers = await getHeaders(baseEnv);
  const csp = parseCsp(headers['Content-Security-Policy-Report-Only']);

  assert.equal(csp['default-src'], "'self'");
  assert.equal(csp['object-src'], "'none'");
  assert.equal(csp['base-uri'], "'self'");
  assert.equal(csp['frame-ancestors'], "'self'");

  assert.match(csp['script-src'], /'self'/);
  assert.match(csp['script-src'], /https:\/\/js\.stripe\.com/);
  assert.match(csp['frame-src'], /https:\/\/checkout\.stripe\.com/);
  assert.match(csp['frame-src'], /https:\/\/hooks\.stripe\.com/);
  assert.match(csp['form-action'], /https:\/\/checkout\.stripe\.com/);

  assert.match(csp['img-src'], /https:\/\/\*\.supabase\.co/);
  assert.match(csp['img-src'], /https:\/\/images\.pexels\.com/);
  assert.match(csp['img-src'], /https:\/\/i\.pravatar\.cc/);
  assert.match(csp['img-src'], /data:/);
  assert.match(csp['font-src'], /'self'/);
  assert.match(csp['media-src'], /blob:/);

  assert.match(csp['connect-src'], /https:\/\/project\.supabase\.co/);
  assert.match(csp['connect-src'], /wss:\/\/project\.supabase\.co/);
  assert.match(csp['connect-src'], /wss:\/\/livekit\.sikaschool\.example/);
  assert.match(csp['connect-src'], /https:\/\/mercure\.sikaschool\.example/);
  assert.match(csp['connect-src'], /https:\/\/api\.stripe\.com/);
});

test('report-only CSP maps local HTTP development endpoints to matching schemes', async () => {
  const headers = await getHeaders({
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
    NEXT_PUBLIC_LIVEKIT_SERVER_URL: 'ws://127.0.0.1:7880',
    NEXT_PUBLIC_MERCURE_URL: 'http://localhost:3001/.well-known/mercure',
  });
  const csp = parseCsp(headers['Content-Security-Policy-Report-Only']);

  assert.match(csp['connect-src'], /http:\/\/127\.0\.0\.1:54321/);
  assert.match(csp['connect-src'], /ws:\/\/127\.0\.0\.1:54321/);
  assert.match(csp['connect-src'], /ws:\/\/127\.0\.0\.1:7880/);
  assert.match(csp['connect-src'], /http:\/\/localhost:3001/);
});
