# Changelog

## 0.9.0 (not published yet)

- Added `--since <report>`: only what is new since an earlier report. It names add-ons that were added, removed or changed, and new matches. See [Check regularly](docs/WATCH.md).
- Added the scheduled tasks of Claude Code, which an attack can use to come back.
- Changed `--json`: new fields `created` and, for each add-on, `fingerprint`. The new kind `task` is a scheduled task.

## 0.8.1 (2026-12-28)

- Added 324 skills of ClawHavoc by name, the accounts that published most of the others, and four more of its download addresses and programs.
- Changed the answer for a package without a version when its newest versions are recorded as malicious, for example `postmark-mcp`: it is now a medium match and no longer a weak one.

## 0.8.0 (2026-12-27)

- Added agents that are not known by name. Every hidden folder with skills or MCP servers in it is checked, and the report names all of them.
- Added Kimi Code and Qwen Code with their projects, plugins and extra skill folders, extensions of Gemini CLI, and the MCP settings of editor extensions such as Cline.
- Added every editor made from VS Code, whatever its name is.
- Added a page that checks a skill, a plugin or MCP settings in the browser. It is one file and may not connect to anything.
- Added skills that are a single file, and commands in YAML settings. The rest of such settings is named as not read.
- Fixed settings in TOML: only the last of several hooks was read, and servers in an inline table or with a dotted name were missed.
- Changed `--json`: new field `coverage.agentFolders`.

## 0.7.0 (not on npm, part of 0.8.0)

- Added many more ways to start a package, such as `npm x`, `pnpm -g add`, `deno run npm:`, `npm create`, `pip download` and `uv run --with`, and commands that are split over lines, use a variable or are encoded in Base64.
- Added known addresses that are written as a subdomain, as one number or in encoded text.
- Added packages named in `package.json`, `pyproject.toml`, imports and the header of a Python script, and commands in YAML, JSON, Dockerfiles, notebooks and UTF-16 scripts.
- Added archives, programs and bridges such as `mcp-remote` to what is named as not checked.
- Fixed damaged settings and lockfiles, which could stop the whole check. They are now reported, and the rest is still checked.
- Fixed folders more than 12 levels deep, which were reported as skipped. Real plugins have them.
- Changed the skill so that every answer ends with how much was checked. It has now been tried in Codex too.
- Fixed text that was made to keep the check busy, and links that lead out of a skill.
- Fixed false alarms for the empty packages that npm leaves in place of removed ones, for built-in Node.js modules and for ordinary sentences.

## 0.6.0 (2026-12-26)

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
