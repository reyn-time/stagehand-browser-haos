# Repository instructions

## GitHub CLI access

If `gh` reports an invalid or missing login in Codex's sandbox after the user has logged in through PowerShell, verify authentication from an execution context that can access the host keyring, or use the connected GitHub tool, before asking the user to reauthenticate. Treat network failures as context-specific. Never expose token values in command output.

## Agent skills

### Issue tracker

Issues are tracked as local Markdown files under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the default triage labels. See `docs/agents/triage-labels.md`.

### Domain docs

Use the single-context layout. See `docs/agents/domain.md`.
