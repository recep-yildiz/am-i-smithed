# Inside your agent

## Claude Code

`recep-yildiz/am-i-smithed` is the address of this repository on GitHub, not a folder on your computer. It is the same for everyone, so copy the commands as they are. The skill needs Node.js, because it runs the npm package.

```
/plugin marketplace add recep-yildiz/am-i-smithed
/plugin install am-i-smithed@am-i-smithed
```

Then type `/am-i-smithed:smith-check`. The answer looks like this (sample data):

<p align="center"><img src="../assets/claude-code.svg" alt="Sample Claude Code session: the plugin is installed, the check runs, 16 add-ons have no known record and two connectors could not be checked" width="100%"></p>

The agent reads the report, so the names and paths in it reach the company behind your agent. In a terminal nothing leaves the computer.

## Codex

Copy the skill into the folder that Codex reads:

```sh
git clone --depth 1 https://github.com/recep-yildiz/am-i-smithed
mkdir -p ~/.agents/skills
cp -R am-i-smithed/plugin/skills/smith-check ~/.agents/skills/
```

Then ask Codex to check this computer with smith-check. An answer looks like this (redrawn from a real one, translated and shortened):

<p align="center"><img src="../assets/codex.svg" alt="Codex runs smith-check: 21 plugins, 17 skills and 4 MCP servers have no known malicious record" width="100%"></p>

## Other agents

The folder `plugin/skills/smith-check` is a plain skill, so other agents that read skills can use a copy of it too. It has been tried in Claude Code and Codex so far.
