/* eslint-disable no-console -- CLI wrapper, no secret values logged */
import { loadEnvFile } from 'node:process';
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const writeTypes = args[0] === '--write-types';
if (writeTypes) args.shift();
if (args.includes('--linked')) {
  loadEnvFile('.env.operations.local');
  const project = (await readFile('supabase/.temp/project-ref', 'utf8')).trim();
  if (process.env.SUPABASE_PROJECT_REF !== project)
    throw new Error('Configured and linked Supabase projects differ');
}
const executable =
  process.platform === 'win32'
    ? resolve('node_modules/@supabase/cli-windows-x64/bin/supabase.exe')
    : resolve('node_modules/.bin/supabase');
const child = spawn(executable, args, {
  windowsHide: true,
  stdio: writeTypes ? ['inherit', 'pipe', 'inherit'] : 'inherit',
});
let output = '';
if (writeTypes)
  child.stdout.on('data', data => {
    output += data;
  });
child.on('error', error => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on('close', async code => {
  if (writeTypes && code === 0) {
    if (!output.includes('export type Database'))
      throw new Error('Type generation did not return the Database schema');
    await writeFile('types/supabase.ts', output);
    console.log('Updated types/supabase.ts');
  }
  process.exitCode = code || 0;
});
