---
name: "at-deliver-ticket"
description: "Deliver one local roadmap ticket from claim through tests, roadmap evidence and handoff. Use for /deliver-ticket or an explicit ticket delivery request."
---

From repository root run python .agents/agent-toolkit/focus.py plan ID.
Use the roadmap ID. Check all groups for collisions even if using --scope.
Replan after editing. Inspect scripts before focused tests then required suite.
Never execute cached text. For eligible tracked single-category changes run
focus.py verify ID before closing. It proves whitespace only. Run focus.py
handoff ID and ticket.py show ID for evidence and next action.

1. Read applicable AGENTS.md, .agents/agent-toolkit/PROJECT.md and TICKETS.md.
   With at-context-budget and at-targeted-search read only the requested roadmap
   row, criteria and target files. Check git status and worktrees. Stop on overlap.
2. Check show then claim with ticket.py before editing. One writer, one checkout.
   On refusal stop. Resume only after explicit coordination with the former writer.
   Recheck revision before edits and publication. Record blockers immediately.
3. Keep simple changes on the current economical authorized model. For ambiguous
   or cross-cutting work plan dependencies first, use available reasoning quota.
   If quota runs out record blocked and hand off. Never start a paid session.
4. Use at-debugging on failures, at-next-react for UI and at-task-validation
   for minimal deterministic tests. Capture baseline then repeat identical commands.
   For UI add local at-playwright-checks when relevant. Avoid live services.
5. For auth, private data, destructive operations or wide impact use
   at-security-review and request independent read-only at-code-review from an
   authorized reviewer. Block pending review if unavailable. Otherwise self-check diff.
6. Use at-roadmap-handoff. Update only the ticket row with before/after, files,
   commands, actual results and omissions. Update journal by revision. Report
   owner, branch, residual risk and next action. Never claim unrun checks.
