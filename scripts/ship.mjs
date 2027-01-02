import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const env = { ...process.env, GIT_TERMINAL_PROMPT: '0' };

function run(
  command,
  args,
  failureMessage,
  { capture = false, statuses = [0] } = {}
) {
  const result = spawnSync(command, args, {
    cwd,
    env,
    encoding: 'utf8',
    stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'],
  });

  if (result.error || !statuses.includes(result.status)) {
    const detail = result.error ? ` (${result.error.message})` : '';
    throw new Error(`${failureMessage}${detail}`);
  }

  return result;
}

try {
  const branch = run(
    'git',
    ['branch', '--show-current'],
    'Branche Git introuvable.',
    {
      capture: true,
    }
  ).stdout.trim();
  if (branch !== 'main') {
    throw new Error('Lancez cette commande depuis la branche main.');
  }

  run('git', ['add', '-A'], 'Impossible de préparer les modifications.');
  const staged = run(
    'git',
    ['diff', '--cached', '--quiet', '--exit-code'],
    'Impossible de vérifier les modifications préparées.',
    { statuses: [0, 1] }
  );

  if (staged.status === 0) {
    console.log('Rien à commiter. Aucun push effectué.');
  } else {
    const message =
      process.argv.slice(2).join(' ').trim() || 'chore: mettre à jour le dépôt';
    run(
      process.execPath,
      [process.env.npm_execpath, 'run', 'type-check'],
      'Le contrôle TypeScript a échoué. Les modifications restent dans l’index.'
    );
    run('git', ['commit', '-m', message], 'Échec du commit.');
    const sha = run(
      'git',
      ['rev-parse', '--short', 'HEAD'],
      'SHA du commit introuvable.',
      {
        capture: true,
      }
    ).stdout.trim();
    run(
      'git',
      ['-c', 'credential.interactive=false', 'push', 'origin', 'main'],
      `Le commit ${sha} reste local. Relancez git push origin main après correction.`
    );
    console.log(`Commit ${sha} poussé sur origin/main.`);
  }
} catch (error) {
  console.error(`ship : ${error.message}`);
  process.exitCode = 1;
}
