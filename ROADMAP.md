# Roadmap

Each version is released when its list is done and every new claim has a test. The order can change when an attack needs a quick answer.

## 0.4: honest and thorough answers (done)

- "Not checked" for everything that was not compared, with the reason
- Every file of a skill, and the local scripts behind hooks and MCP servers
- Lockfiles and indirect packages
- A technical report for each add-on, and the date of the package list

## 0.5: every agent, every project (done)

- Find projects from the records that each agent keeps on the computer, so that one run covers all of them
- Follow settings folders that were moved, such as `CLAUDE_CONFIG_DIR` and `CODEX_HOME`
- Read the skill records of ClawHub, and the MCP settings of OpenClaw

## 0.6: lists that stay fresh

- A daily job that refreshes the package list and opens a change when it differs
- Releases built and published by GitHub Actions, with proof of the commit they come from (npm provenance)
- A form to report an attack, and checks that reject a trace without a public source

## 0.7: install without Node.js

- Programs for Windows, macOS and Linux on the release page
- Homebrew and Scoop
- Try the skill inside other agents than Claude Code, and document the ones that work
- Read the projects of newer OpenCode versions, which are in a database
- Tests by hand on real Windows and Linux computers

## 1.0

- The format of `--json` and of the campaign files stays compatible from here on
- At least one campaign contributed by somebody else
