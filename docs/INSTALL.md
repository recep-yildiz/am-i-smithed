# The plugin for Claude Code

`recep-yildiz/am-i-smithed` is the address of this repository on GitHub, not a folder on your computer. It is the same for everyone, so copy the commands as they are. The skill needs Node.js, because it runs the npm package.

```
/plugin marketplace add recep-yildiz/am-i-smithed
/plugin install am-i-smithed@am-i-smithed
```

Then type `/am-i-smithed:smith-check`. The answer looks like this (sample data):

<p align="center"><img src="../assets/claude-code.svg" alt="Sample Claude Code session: the plugin is installed, the check runs, 16 add-ons have no known record and two connectors could not be checked" width="100%"></p>

The agent reads the report, so the names and paths in it reach the company behind your agent. In a terminal nothing leaves the computer.

## Other agents

The folder `plugin/skills/smith-check` is a plain skill. An agent that reads skills can use a copy of it, for example in `~/.agents/skills`. It has only been tried in Claude Code so far.
