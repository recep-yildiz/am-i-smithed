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

## 0.6: lists that stay fresh (done)

- A daily job that rebuilds the package list and refuses a broken one
- `--package-list`, to use a newer list between two versions
- Forms to report an attack, and checks that reject a trace without a public source
- Publishing from GitHub Actions, which waits for the owner to turn it on

## 0.7: hard to fool (done)

- Commands and addresses that are hidden, encoded, split or written in an unusual way
- Damaged and hostile files, which must never stop or trap the check
- A comparison with thousands of real skills and servers from npm, to find false alarms

## 0.8: every agent, also the ones that come later (done)

- Agents recognised by what their folder holds, and not by a list of names
- Kimi Code and Qwen Code, extensions of Gemini CLI, and editors made from VS Code
- A page that checks a skill or MCP settings in the browser, with the same code and without a connection

## 0.9: keep watching

- Only what is new since the last report, for checks that run every week
- A skill that sets up such a check in agents with scheduled tasks

## 0.10: install without Node.js

- The page on the web, rebuilt with every new package list (done)
- Programs for Windows, macOS and Linux on the release page
- Homebrew and Scoop
- Try the skill inside other agents than Claude Code and Codex, and document the ones that work
- Tests by hand on real Windows and Linux computers

## 1.0

- The format of `--json` and of the campaign files stays compatible from here on
- At least one campaign contributed by somebody else
