# More ways to install

Everything here lives in this repository, so each tool needs its address once. `recep-yildiz/am-i-smithed` is that address on GitHub, not a folder on your computer. It is the same for everyone, so copy the commands as they are.

## Homebrew (macOS, Linux)

```sh
brew tap recep-yildiz/am-i-smithed https://github.com/recep-yildiz/am-i-smithed
brew install am-i-smithed
```

## Scoop (Windows)

```powershell
scoop install https://raw.githubusercontent.com/recep-yildiz/am-i-smithed/main/bucket/am-i-smithed.json
```

## Inside an agent

The skill needs Node.js, because it runs the npm package.

Claude Code:

```
/plugin marketplace add recep-yildiz/am-i-smithed
/plugin install am-i-smithed@am-i-smithed
```

Then type `/am-i-smithed:smith-check`. The answer looks like this (sample data):

<p align="center"><img src="../assets/claude-code.svg" alt="Sample Claude Code session: the plugin is installed, the check runs, 16 add-ons have no known record and two connectors could not be checked" width="100%"></p>

Codex and the ChatGPT desktop app, in the chat:

```
$skill-installer install https://github.com/recep-yildiz/am-i-smithed/tree/main/plugin/skills/smith-check
```

For any other agent that reads skills, copy the folder `plugin/skills/smith-check` into its skills folder, for example `~/.agents/skills`.
