/* eslint-disable no-console -- Read-only CLI verification report */
import { loadEnvFile } from 'node:process';
import { spawn } from 'node:child_process';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

loadEnvFile('.env.operations.local');
const project = (await readFile('supabase/.temp/project-ref', 'utf8')).trim();
const pooler = new URL(
  (await readFile('supabase/.temp/pooler-url', 'utf8')).trim()
);
const api = new URL(process.env.SUPABASE_PROJECT_URL);
if (
  process.env.SUPABASE_PROJECT_REF !== project ||
  pooler.username !== `postgres.${project}` ||
  !pooler.hostname.endsWith('.pooler.supabase.com') ||
  api.hostname !== `${project}.supabase.co`
)
  throw new Error('Linked and configured production targets must match');
const password = process.env.SUPABASE_DB_PASSWORD;
if (!password)
  throw new Error(
    'Production DB password is required for read-only inspection'
  );
const sql = await readFile(
  new URL('./db-schema-snapshot.sql', import.meta.url),
  'utf8'
);
const output = resolve('artifacts/dev-schema-sync');
await mkdir(output, { recursive: true });
function command(args, env, input) {
  return new Promise((resolveResult, reject) => {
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
        ? resolveResult(stdout)
        : reject(new Error(stderr.replaceAll(password, '[redacted]')))
    );
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}
const pgargs = ['psql', '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-tA'];
const productionEnv = {
  ...process.env,
  PGPASSWORD: password,
  PGHOST: pooler.hostname,
  PGPORT: pooler.port || '5432',
  PGUSER: pooler.username,
  PGDATABASE: 'postgres',
  PGSSLMODE: 'require',
  PGCONNECT_TIMEOUT: '15',
  PGAPPNAME: 'sikaschool-readonly-schema-parity',
};
const pgkeys = [
  'PGPASSWORD',
  'PGHOST',
  'PGPORT',
  'PGUSER',
  'PGDATABASE',
  'PGSSLMODE',
  'PGCONNECT_TIMEOUT',
  'PGAPPNAME',
];
if (process.argv.includes('--production-only')) {
  const raw = await command(
    [
      'run',
      '--rm',
      '-i',
      '--name',
      `sikaschool-schema-read-${randomUUID()}`,
      ...pgkeys.flatMap(key => ['-e', key]),
      'postgres:17',
      ...pgargs,
    ],
    productionEnv,
    sql
  );
  const schema = JSON.parse(raw.trim());
  await writeFile(
    resolve(output, 'production-schema.json'),
    JSON.stringify(schema, null, 2)
  );
  console.log(
    JSON.stringify({
      project,
      migrations: schema.migrations.length,
      relations: Object.keys(schema.relations).length,
      columns: Object.keys(schema.columns).length,
      output,
    })
  );
  process.exit(0);
}
const [localRaw, productionRaw] = await Promise.all([
  command(
    [
      'exec',
      '-i',
      'supabase_db_sikaschool',
      ...pgargs,
      '-U',
      'postgres',
      '-d',
      'postgres',
    ],
    process.env,
    sql
  ),
  command(
    [
      'run',
      '--rm',
      '-i',
      '--name',
      `sikaschool-schema-read-${randomUUID()}`,
      ...pgkeys.flatMap(key => ['-e', key]),
      'postgres:17',
      ...pgargs,
    ],
    productionEnv,
    sql
  ),
]);
const local = JSON.parse(localRaw.trim()),
  production = JSON.parse(productionRaw.trim());
await writeFile(
  resolve(output, 'local-schema.json'),
  JSON.stringify(local, null, 2)
);
await writeFile(
  resolve(output, 'production-schema.json'),
  JSON.stringify(production, null, 2)
);
function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map(key => [key, stable(value[key])])
    );
  return value;
}
const diffs = [];
for (const category of Object.keys(production).sort()) {
  if (category === 'migrations') {
    if (
      JSON.stringify(local[category]) !== JSON.stringify(production[category])
    )
      diffs.push({
        category,
        key: 'versions',
        local: local[category],
        production: production[category],
      });
    continue;
  }
  for (const key of [
    ...new Set([
      ...Object.keys(local[category] || {}),
      ...Object.keys(production[category] || {}),
    ]),
  ].sort()) {
    const a = local[category]?.[key],
      b = production[category]?.[key];
    if (JSON.stringify(stable(a)) !== JSON.stringify(stable(b)))
      diffs.push({ category, key, local: a ?? null, production: b ?? null });
  }
}
const report = {
  checkedAt: new Date().toISOString(),
  project,
  localMigrations: local.migrations.length,
  productionMigrations: production.migrations.length,
  differenceCount: diffs.length,
  differences: diffs,
};
await writeFile(
  resolve(output, 'schema-diff.json'),
  JSON.stringify(report, null, 2)
);
console.log(
  JSON.stringify({
    checkedAt: report.checkedAt,
    localMigrations: report.localMigrations,
    productionMigrations: report.productionMigrations,
    differenceCount: diffs.length,
    differences: diffs.map(({ category, key }) => ({ category, key })),
    output,
  })
);
if (diffs.length) process.exitCode = 1;
