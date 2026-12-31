<p align="center"><img src="assets/banner.svg" alt="am-i-smithed: Is my AI agent compromised? Five robots are checked one by one, and the fourth turns out to be Knockoff, whose eyes light up red behind a cracked robot mask." width="100%"></p>

<p align="center"><b>English</b> · <a href="README.tr.md">Türkçe</a></p>

**Is one of your AI agents working for somebody else?** am-i-smithed compares the skills, agents, MCP servers, hooks and plugins you use with known malicious ones, and looks for the traces that known attacks leave on a computer. It only reads files, needs no account and sends nothing.

```sh
npx am-i-smithed
```

<p align="center"><img src="assets/demo-en.svg" alt="Sample output: a malicious skill and a malicious MCP server among the add-ons in use" width="100%"></p>

The one with red eyes in the banner is Knockoff. It looks like one of your own until somebody checks, and so do these attacks: a helpful looking skill, or a settings file in a cloned project.

## The three answers

| Answer | Meaning |
|---|---|
| **match** | It is, or resembles, a known malicious one. You get the source and the steps to take, in the right order. |
| **no known record** | It was compared and is not on any list. This does not mean safe. |
| **not checked** | There was nothing to compare, for example a server on another computer or a container image. |

There are no scores. `--details` prints a technical report: what was compared for each add-on, and what was not.

## What is compared

| Add-on | Compared |
|---|---|
| Skills, plugins, scheduled tasks of Claude Code | Every file with known malicious files, every text file with known addresses, and the packages named in instructions, scripts and dependency files, also when they are split over lines or encoded in Base64 |
| Hooks, MCP servers | The package they start, the local script they run, and the addresses in both |
| Agents, commands | Known addresses, and the packages they tell the agent to run |
| Projects | `package.json`, `pyproject.toml`, lockfiles of npm, pnpm, Yarn, Bun, uv, Poetry and Pipenv, `requirements.txt`, and planted settings files |
| This computer | Packages installed by npm, pnpm, uv and pipx, files left by known attacks, and command history |

It reads the folders of Claude Code, Claude Desktop, Codex, Cursor, Gemini CLI, Kimi Code, OpenClaw, OpenCode, Qwen Code, VS Code and Windsurf, for your user and in every project they remember. Settings folders that were moved, such as `CODEX_HOME`, are followed.

**Agents that are not on this list work too.** Any hidden folder with skills or MCP servers in it counts as an agent, so a new one is covered from its first day. The model behind it makes no difference: Claude Code with DeepSeek is still Claude Code. The report names every agent folder that was checked. Projects of an unknown agent are only checked if you name their folder.

The lists come from published sources:

- **Packages:** about 226,000 npm and 12,000 PyPI packages from [OSV](https://osv.dev). The list is part of the tool, is rebuilt every day for the next version, and the output shows its date.
- **Attacks:** five campaigns against AI agents, each with its public reports:

| Attack | Known here |
|---|---|
| [LeaderboardCoup](https://research.jfrog.com/post/leaderboardcoup-skills-sh-campaign-windows-infostealer/) | All 33 sites and 488 repositories in the report, which held about 10,000 fake skills |
| [ClawHavoc](https://unit42.paloaltonetworks.com/openclaw-ai-supply-chain-risk/) | 324 of 1,184 skills by name, the four accounts that published 1,141 of them, and the addresses and files of the attack |
| [AI-Hulud](https://www.air.security/blog-posts/ai-hulud) ([more](https://blog.gitguardian.com/ai-hulud-reused-github-accounts/)) | Planted settings and scripts in projects, and files left on the computer |
| [testmetest](https://research.jfrog.com/post/beyond-testmetest-42-hijacked-github-repos/) | Files left on the computer and in projects |
| [Fake Claude Code extension in Cursor](https://www.stepsecurity.io/blog/claude-code-extension-trojanized) | The extension, the files it leaves and the attacker's SSH key |

## How it differs from other tools

| | am-i-smithed | [Snyk Agent Scan](https://github.com/snyk/agent-scan) | `npm audit` |
|---|---|---|---|
| Question | Is something I use known to be malicious, and was I hit? | Does something I use look risky? | Do my dependencies have known problems? |
| Method | Compares with published records | Analyses content | Compares with npm's records |
| Finds new, unreported threats | No | It can | No |
| Your data | Stays on the computer | Skill content and tool descriptions go to its service | The dependency list goes to the registry |
| Needs | Nothing | A Snyk token | A lockfile |
| Starts your MCP servers | Never | In interactive scans, after asking | No |

They answer different questions, so they work well together.

## Install

| You have | Command |
|---|---|
| npm | `npx am-i-smithed` |
| pnpm | `pnpm dlx am-i-smithed` |
| Yarn 2+ | `yarn dlx am-i-smithed` |
| Bun | `bunx am-i-smithed` |

It needs [Node.js](https://nodejs.org) 16 or newer, or Bun. Yarn may refuse a version that is less than a day old. There is no "pipe this script into your shell" installer, because that is the habit these attacks rely on.

In Claude Code you can also type `/am-i-smithed:smith-check` after [installing the plugin](docs/INSTALL.md), and Codex can run [the same skill](docs/INSTALL.md#codex). If you suspect the agent itself, use a terminal: a compromised agent can lie about the result.

### Without a terminal

For ChatGPT, Claude, Kimi and other chats in the browser there is [a page](https://recep-yildiz.github.io/am-i-smithed/) that checks a skill, a plugin or MCP settings **before** you add them. It is a single file. To use it offline, save it, or build it with `npm run page` and open `dist/page/index.html`. Everything happens inside the page, and its security policy forbids every connection. It sees what you drop into it, not your computer. A chat in the browser cannot see your computer either, so the skill does not help there.

## Use

```sh
am-i-smithed                # this computer, the projects your agents remember and the current folder
am-i-smithed ~/projects     # every git project in a folder as well
am-i-smithed --here         # without the projects your agents remember
```

| Option | Result |
|---|---|
| `--details` or `--red-pill` | The technical report |
| `--json` | The same report for scripts |
| `--lang en` or `--lang tr` | The language. It follows your system by default. |
| `--package-list <file>` | A [newer package list](data/README.md) than the bundled one |
| `--since <report>` | Only what is new since an earlier `--json` report, see [Check regularly](docs/WATCH.md) |
| `--list` | The known attacks |

Exit codes: `0` nothing or only weak traces, `1` traces found, `2` the check failed.

## Promises

- **Read only and offline.** It changes nothing, sends nothing and runs nothing it finds. A test fails if the source starts to use network, process or file writing functions.
- **No secrets in the output.** Commands from your history, hooks and MCP servers are never printed.
- **No dependencies.**
- **Every claim here is tested** on Windows, macOS and Linux with harmless samples. See [evidence.test.js](test/evidence.test.js), and [robust.test.js](test/robust.test.js) for hidden, damaged and hostile files. It has never been run against real malware.

## Limits

- New or unreported threats are missed. It is not an antivirus.
- Attackers change names and files, and only published ones are known.
- Plugins built into an agent program are not listed. Remote servers and claude.ai connectors can only be named.
- Only the checked-out branch of a project is read, and nothing inside your GitHub account.

## Contributing

New attacks and new agents keep appearing, so every report helps, and most need no code: [an attack that is missing](../../issues/new?template=attack.yml), [a wrong result](../../issues/new?template=wrong-result.yml) or [an agent that is not covered](../../issues/new?template=agent.yml). [CONTRIBUTING.md](CONTRIBUTING.md) has the rules and explains how the tool stays current. See also the [roadmap](ROADMAP.md) and the [changelog](CHANGELOG.md).

## License

[MIT](LICENSE). An independent project, not affiliated with the companies or films mentioned here.
