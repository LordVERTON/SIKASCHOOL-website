# Local delivery protocol v1

From the checkout root use Python 3 and Git on local NTFS or POSIX.
Codex selects $at-deliver-ticket from .agents/skills. Freebuff Desktop (Buffy)
selects at-deliver-ticket there or reads its SKILL.md explicitly. Claude Code
uses /at-deliver-ticket from .claude/skills. Refresh discovery on next normal
open. /deliver-ticket is the intent, not a registered alias. Dot reads this file
and the same JSON via show. Never load both copies.

PowerShell example, separate steps. Only record tests actually executed.

    $t = '.agents/agent-toolkit/ticket.py'
    python $t claim AT-12 codex
    python $t show AT-12
    python $t update AT-12 codex --revision 1 --status blocked --blocker quota --next wait
    python $t resume AT-12 buffy --previous codex --revision 2
    python $t update AT-12 buffy --revision 3 --status done --proof unit-pass

Schema per revision in git common dir /agent-tickets/<ID>/<revision>.json
(outside index, shared across linked worktrees, local to one clone).
ticket matches uppercase PREFIX-number, owner is dot/codex/buffy/claude,
branch and worktree from Git, revision integer starting at 1, action claim/update/resume,
timestamp ISO UTC, status active/blocked/handoff/done, tests array of category-result
for this revision, blocker nullable code, next action code. See --help for enums.
Keep branch names and paths non-sensitive. No logs, credentials or arbitrary notes.
Add exact sanitized commands and outcomes in roadmap. Proof is self-reported.

Highest revision wins. A stale claim never expires. Confirm cessation with the
previous writer or obtain explicit human authorization before resume, even for
the same owner after interruption. Never retry a lost race automatically.
Orphan temporary files have no authority. Unsupported hard links fail closed.
Owner is cooperative, not authentication. Coordinate separate clones manually.
