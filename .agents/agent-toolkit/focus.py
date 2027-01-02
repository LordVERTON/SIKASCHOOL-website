"""Local planning and evidence. No model, network or project script execution."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from datetime import datetime, timezone

calls = reads = size = 0


def run(*args, check=True):
    global calls
    calls += 1
    return subprocess.run(args, capture_output=True, check=check)


def git(*args):
    return run('git', '--no-optional-locks', *args).stdout


def read(path):
    global reads, size
    if path.is_symlink() or getattr(path, 'is_junction', lambda: False)():
        raise ValueError('unsafe input')
    data = path.read_bytes()
    reads += 1
    size += len(data)
    return data


def save(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        f.write(json.dumps(data, sort_keys=True).encode())
    os.replace(f.name, path)


def main():
    p = argparse.ArgumentParser()
    p.add_argument('action', choices=['plan', 'verify', 'handoff'])
    p.add_argument('ticket')
    p.add_argument('--scope', choices=['docs', 'ui', 'logic', 'risk', 'all'], default='all')
    a = p.parse_args()
    if not re.fullmatch('[A-Z][A-Z0-9]{0,11}-[0-9]{1,8}', a.ticket):
        p.error('invalid ticket')
    if Path(git('rev-parse', '--show-toplevel').decode().strip()).resolve() != Path.cwd():
        p.error('start at Git root')
    home = Path(git('rev-parse', '--absolute-git-dir').decode().strip()) / 'at-local'
    home.mkdir(exist_ok=True)
    if home.resolve() != home.absolute():
        p.error('unsafe directory')
    head = git('rev-parse', 'HEAD').decode().strip()
    trees = git('worktree', 'list', '--porcelain').count(b'worktree ')
    raw = git('status', '--porcelain=v1', '--no-renames', '-zuall')
    changes = [x[3:].decode(errors='replace') for x in raw.split(b'\0') if x]
    def group(name):
        if re.search(r'auth|secret|stripe|payment|supabase|\.env|\.sql|package|lock|security|proxy', name, re.I):
            return 'risk'
        if name.endswith('.md'):
            return 'docs'
        return 'ui' if name.endswith(('.tsx', '.css')) else 'logic'
    selected = [n for n in changes if a.scope in ('all', group(n))]
    kinds = sorted(set(map(group, changes)))
    pkg = Path('package.json')
    source = read(pkg) if pkg.exists() else b'{}'
    key = hashlib.sha256(head.encode() + source + read(Path(__file__))).hexdigest()
    cache = home / 'inventory.json'
    allowed = ['lint', 'typecheck', 'type-check', 'test', 'test:ux', 'test:services']
    hit = cache.exists() and (entry := json.loads(read(cache))).get('key') == key
    if not hit:
        scripts = json.loads(source).get('scripts', {})
        entry = dict(key=key, names=[s for s in allowed if s in scripts])
        save(cache, entry)
    tests = ['diff-check']
    if 'risk' in kinds:
        tests += ['independent-security-review', 'negative-cases']
    if 'ui' in kinds:
        tests += ['local-browser']
    if set(kinds) - {'docs'}:
        tests += ['focused-unit', 'lint-types', 'required-safe-suite']
    def display(name):
        return name if re.fullmatch(r'[\w./\[\]-]{1,120}', name) and group(name) != 'risk' else '[redacted]'
    out = dict(ticket=a.ticket, head=head[:12], worktrees=trees, changed=len(changes),
               groups=kinds, selected=len(selected), files=list(map(display, selected[:8])),
               inventory_hit=hit, available=[s for s in allowed if s in entry['names']],
               plan=tests, required_skill='at-security-review' if 'risk' in kinds else 'at-task-validation')
    journal = Path(__file__).with_name('ticket.py')
    if a.action != 'plan':
        row = json.loads(run(sys.executable, str(journal), 'show', a.ticket).stdout)
        if row['worktree'] != str(Path.cwd()) or row['status'] not in ('active','blocked','handoff','done'):
            p.error('wrong checkout or invalid journal')
        out.update(status=row['status'], revision=int(row['revision']))
        if row.get('next') in ('inspect','implement','test','review','roadmap','wait','close'):
            out['next'] = row['next']
        out['proof_count'] = len(row['tests'])
    # One latest observation per category. Never replay a stored command or note.
    facts = {'docs': 'markdown-lines', 'ui': 'ui-lines', 'logic': 'logic-lines'}
    if a.action == 'verify':
        if len(kinds) != 1 or kinds[0] not in facts or row['status'] != 'active':
            p.error('learning requires one non-sensitive category and active claim')
        scope = kinds[0]
        # Only tracked changes with a complete diff, no untracked or binary inputs.
        if any(x.startswith(b'??') for x in raw.split(b'\0')):
            p.error('untracked changes outside proof')
        stat = git('diff','--no-ext-diff','--no-textconv','--numstat','-z','HEAD')
        if not stat or any(x.startswith(b'-') for x in stat.split(b'\0')):
            p.error('empty or binary diff')
        def fingerprint():
            return hashlib.sha256(git('diff','--no-ext-diff','--no-textconv','HEAD')).hexdigest()
        before = fingerprint()
        result = run('git','diff','--no-ext-diff','--no-textconv','--check','HEAD',check=False)
        if result.returncode not in (0,2):
            p.error('diff check unavailable')
        if json.loads(run(sys.executable, str(journal), 'show', a.ticket).stdout) != row:
            p.error('ticket changed')
        if before != fingerprint() or head != git('rev-parse','HEAD').decode().strip() or raw != git('status','--porcelain=v1','--no-renames','-zuall'):
            p.error('changed during check')
        fact = dict(ticket=a.ticket, revision=out['revision'], head=head, diff=before,
                    date=datetime.now(timezone.utc).isoformat(), proof='git-diff-check',
                    fact=facts[scope], outcome='fail' if result.returncode else 'pass',
                    heuristic='check-whitespace-first' if result.returncode else 'none', review='pending')
        path = home / (scope + '.json')
        prior = json.loads(read(path)) if path.exists() else {}
        if any(prior.get(k) != v for k,v in fact.items() if k != 'date'):
            save(path, fact)
        if result.returncode:
            p.error('diff check failed; historical observation only')
        out['verified'] = 'git-diff-check-only'
    out['hints'] = []
    for kind in kinds:
        path = home / (kind + '.json')
        if kind in facts and path.exists():
            note = json.loads(read(path))
            if note.get('fact') == facts[kind] and note.get('head') == head and note.get('proof') == 'git-diff-check':
                if note.get('outcome') == 'fail':
                    out['hints'].append(kind + ':prior-diff-check-failure; inspect whitespace early')
                else:
                    out['hints'].append(kind + ':historical-whitespace-check-only')
    out.update(commands=calls, file_reads=reads, bytes_read=size)
    print(json.dumps(out, separators=(',', ':')))


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, TypeError, KeyError, AttributeError, subprocess.CalledProcessError):
        raise SystemExit('refused: check Git, journal, local cache and diff')
