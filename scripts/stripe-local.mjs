/* eslint-disable no-console -- Local Stripe CLI maintenance; secrets never logged */
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';

const source = await readFile('.env.local', 'utf8');
const local = parseEnv(source);
if (
  local.STRIPE_MODE !== 'test' ||
  !/^(sk|rk)_test_/.test(local.STRIPE_SECRET_KEY || '')
)
  throw new Error('Stripe local requires STRIPE_MODE=test and a test key');
for (const name of ['NEXT_PUBLIC_APP_URL', 'NEXT_PUBLIC_SUPABASE_URL'])
  if (!['localhost', '127.0.0.1'].includes(new URL(local[name]).hostname))
    throw new Error('Local application and database required');
const env = { ...process.env, STRIPE_API_KEY: local.STRIPE_SECRET_KEY };
function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('docker', args, { env, windowsHide: true });
    let stdout = '',
      stderr = '';
    child.stdout.on('data', data => {
      stdout += data;
    });
    child.stderr.on('data', data => {
      stderr += data;
    });
    child.on('error', reject);
    child.on('close', code =>
      code === 0
        ? resolve(stdout)
        : reject(
            new Error(
              stderr
                .replaceAll(local.STRIPE_SECRET_KEY, '[redacted]')
                .replace(/whsec_[\w]+/g, '[redacted]')
            )
          )
    );
  });
}
const compose = [
  'compose',
  '--env-file',
  '.env.local',
  '-f',
  'docker-compose.stripe.yml',
];
switch (process.argv[2] || 'start') {
  case 'start': {
    const output = await run([
      'run',
      '--rm',
      '-e',
      'STRIPE_API_KEY',
      'stripe/stripe-cli:v1.57.0',
      '--device-name',
      'sikaschool-local',
      'listen',
      '--skip-update',
      '--print-secret',
    ]);
    const secret = output.match(/whsec_[A-Za-z0-9_]+/)?.[0];
    if (!secret)
      throw new Error('Stripe did not return a local signing secret');
    const entry = 'STRIPE_WEBHOOK_SECRET=' + JSON.stringify(secret);
    await writeFile(
      '.env.local',
      /^STRIPE_WEBHOOK_SECRET=/m.test(source)
        ? source.replace(/^STRIPE_WEBHOOK_SECRET=.*$/m, entry)
        : source.trimEnd() + '\n' + entry + '\n'
    );
    await run([...compose, 'up', '-d']);
    console.log(
      'Stripe test listener started. Local webhook secret synchronized; restart Next.js if needed.'
    );
    break;
  }
  case 'stop':
    await run([...compose, 'down']);
    console.log('Stripe test listener stopped.');
    break;
  case 'status':
    console.log(await run([...compose, 'ps']));
    break;
  default:
    throw new Error('Expected start, stop or status');
}
