# Changelog

## 0.6.0 (not released yet)

- Added a daily job that rebuilds the malicious package list from OSV, and `--package-list` to use a newer list than the bundled one.
- Added 46 addresses and 3 files to LeaderboardCoup that were published after the first report.
- Added forms to report an attack or a wrong result, and automatic checks for contributed attacks. One of them opens the public report behind each trace.
- Added publishing on npm from GitHub without a token. It is off until the owner turns it on.

## 0.5.0 (not on npm, part of 0.6.0)

- Added the projects that Claude Code, Codex, Gemini CLI, OpenCode, OpenClaw, VS Code, VSCodium, Cursor and Windsurf remember, including the ones that are kept in a database. One run now covers all of them. `--here` leaves them out.
- Added settings folders moved with `CLAUDE_CONFIG_DIR`, `CODEX_HOME`, `GEMINI_CLI_HOME`, `OPENCLAW_STATE_DIR`, `OPENCLAW_WORKSPACE_DIR`, `XDG_CONFIG_HOME` and `XDG_DATA_HOME`.
- Added the MCP servers, workspaces and extra skill folders in the settings of OpenClaw.
- Added where a skill from ClawHub was installed from.
- Changed `--json`: new fields `coverage.projects` and `installedFrom`. The folders of remembered projects are left out of it.

## 0.4.0 (not on npm, part of 0.6.0)

- Added "not checked" for hooks and MCP servers with nothing to compare, such as container images, downloads and remote servers. They used to be listed as "no known record".
- Added a comparison of every file in a skill or plugin, including scripts, dependency files and known addresses.
- Added the local scripts that hooks and MCP servers start.
- Added lockfiles of npm, pnpm, Yarn, Bun, uv, Poetry and Pipenv, the pnpm store, and packages installed by uv and pipx.
- Added the ClawHavoc campaign and the OpenClaw skill folders.
- Added `--details`, a technical report. `--red-pill` does the same.
- Added the date of the package list to the output, with a warning after 30 days.
- Fixed a package name followed by a comma or a full stop, which was missed.
- Fixed commands with quotes inside a path, and commands written as a list in scripts.
- Changed `--json`: new fields `version`, `packageList`, `filesCompared`, `packages` and `notChecked`.
- Changed the banner: the fourth robot is now Knockoff, a character of our own.
- Removed Homebrew, Scoop and the downloads from the README until the first GitHub release.

## 0.3.1 (not on npm)

- Added plugins synced from a claude.ai account.
- Added "not checked" for remote MCP servers and claude.ai connectors.

## 0.3.0 (2026-12-25)

- Added a list of the skills, agents, commands, plugins, MCP servers and hooks in use, with an answer for each.
- Added malicious npm and PyPI packages from OSV.
- Added the testmetest and Cursor extension campaigns.
- Added a skill for Claude Code.

## 0.2.0 (2026-12-25)

- First version on npm, with the LeaderboardCoup and AI-Hulud campaigns.
