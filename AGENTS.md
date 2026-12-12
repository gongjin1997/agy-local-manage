# Development

This repository holds the local console for the agy command line (`node cli.js console`).
The Antigravity desktop client (patching, translation, context unlock) was removed when the console
was merged into `main`; its last version is commit `6c9b52b`. Design notes are in `DESIGN.md`.

## Source changes

- The console page lives in `src/console/` (`index.html`, `styles.css`, `icon.svg`, `js/*.js`).
  `npm run build:console` concatenates it into `meter-cli-management-view.js`; include the
  rebuilt bundle with console changes. `node scripts/build-console.js --check` reports a stale bundle.
- Server modules:
  - `meter-cli-account-ui.js`: HTTP routes, server-sent events, sign-in and the background daemon.
  - `meter-cli-accounts.js`: saved accounts, quota (`agy usage --json`) and agy settings.
  - `meter-cli-switcher.js`: switching accounts and automatic switching.
  - `meter-cli-processes.js`: agy processes, sessions, new tasks, stop and resume.
  - `meter-cli-session-tools.js`: files, searches and commands of one session, from its transcript.
  - `meter-cli-usage.js`: token usage, reference cost, context budgets, read from agy transcripts.
  - `meter-cli-convdb.js`: read-only reader for agy's conversation databases (model, time to first token, generation time).
  - `meter-cli-network.js`: the proxy for agy started by the console, detection and a connectivity test.
  - `meter-cli-diagnostics.js`: the diagnostics checks and report.
  - `meter-cli-activity.js`: the activity log.
  - `meter-cli-agy.js`, `meter-cli-statusline.js`, `meter-cli-adapter.js`, `meter-cli-companion.js`:
    agy paths and helpers, and the terminal status line.
- Run `npm test` after source changes. Tests use temporary directories for settings, transcripts and usage data.
- Keep local transcripts, captures and backups outside the repository.
- The runtime uses Node.js built-ins only. No `npm install` is needed. Use Node.js 22.4 or later; reading agy's conversation databases (`node:sqlite`) needs 22.13 or later.

## Running

```sh
node cli.js console          # start in the background and open the browser
node cli.js console status   # address, PID and log file
node cli.js console stop
```

Do not stop the agy process that runs the agent session itself from inside that session.

## Release versioning

- Releases starting from `1.0.0` (tag `v1.0.0`) increment the third segment as an integer and carry into the second segment after `99`:
  `1.0.0` -> `1.0.1` -> ... -> `1.0.9` -> `1.0.10` -> ... -> `1.0.99` -> `1.1.0`.
- The version is `version` in `package.json`.

## Agent interaction guidelines

- **Do not modify code unprompted**: The user edits code exclusively in their IDE. Do not edit files, refactor, or run build/install commands unless explicitly requested.
- **Context-aware fast answers**: When a question involves project features or code logic, quickly read the relevant source code in the context to verify facts, then answer concisely in plain, direct language (白话). Avoid unnecessary deep searches or lengthy test runs.
- **Pure conversational questions**: If a question does not involve code or project internals, answer immediately without inspecting files or running shell commands.
