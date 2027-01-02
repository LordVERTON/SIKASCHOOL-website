"""Local ticket journal. Each immutable revision is its own exclusive lock."""
import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile


def git(*args):
    return subprocess.check_output(['git', 'rev-parse', *args], encoding='utf8').strip()


def require(ok, message):
    if not ok:
        raise ValueError(message)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['show', 'claim', 'update', 'resume'])
    parser.add_argument('ticket')
    parser.add_argument('owner', nargs='?', choices=['dot', 'codex', 'buffy', 'claude'])
    parser.add_argument('--revision', type=int)
    parser.add_argument('--previous', choices=['dot', 'codex', 'buffy', 'claude'])
    parser.add_argument('--status', choices=['active', 'blocked', 'handoff', 'done'])
    parser.add_argument('--blocker', choices=['collision', 'quota', 'access', 'test', 'approval'])
    parser.add_argument('--next', choices=['inspect', 'implement', 'test', 'review', 'roadmap', 'wait', 'close'])
    parser.add_argument('--proof', action='append', choices=[
        f'{test}-{result}' for test in ('unit', 'lint', 'build', 'e2e', 'sync', 'manual', 'protocol')
        for result in ('pass', 'fail')])
    a = parser.parse_args()
    require(re.fullmatch(r'[A-Z][A-Z0-9]{0,11}-[0-9]{1,8}', a.ticket), 'invalid roadmap ID')
    base = Path(git('--path-format=absolute', '--git-common-dir')) / 'agent-tickets' / a.ticket
    revision = max((int(p.stem) for p in base.glob('*.json')), default=0)
    old = json.loads((base / f'{revision}.json').read_bytes()) if revision else {}
    if a.action == 'show':
        require(old, 'unclaimed')
        print(json.dumps(old))
        return
    require(a.owner, 'owner required')
    root = Path(git('--show-toplevel'))
    branch = git('--abbrev-ref', 'HEAD')
    require(re.fullmatch(r'[\w./-]{1,100}', branch), 'unsupported branch')
    context = dict(owner=a.owner, branch=branch, worktree=str(root))
    if a.action == 'claim':
        require(not revision, 'already claimed; inspect before explicit resume')
    else:
        require(revision and a.revision == revision and old['status'] != 'done', 'missing, stale or closed')
        if a.action == 'resume':
            require(a.previous == old['owner'], 'confirm previous owner')
        else:
            require(all(old[k] == v for k, v in context.items()), 'wrong owner or checkout')
    status = a.status or 'active'
    require((status == 'blocked') == bool(a.blocker), 'blocker mismatch')
    require(status != 'done' or (a.proof and all(x.endswith('-pass') for x in a.proof)),
            'closing requires passing proof')
    record = dict(context, ticket=a.ticket, revision=revision+1, action=a.action,
                  timestamp=datetime.now(timezone.utc).isoformat(), status=status,
                  tests=a.proof or [], blocker=a.blocker, next=a.next or
                  {'done': 'close', 'blocked': 'wait'}.get(status, 'inspect'))
    base.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=base, delete=False) as temp:
        temp.write(json.dumps(record).encode())
        temp.flush()
        os.fsync(temp.fileno())
    try:
        # Atomic create-if-absent on NTFS and POSIX. Never overwrite another writer.
        os.link(temp.name, base / f'{revision+1}.json')
    finally:
        Path(temp.name).unlink()
    print(json.dumps(record))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, subprocess.CalledProcessError, KeyError) as error:
        raise SystemExit(f'refused: {error}')
