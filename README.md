<p align="center"><img src="assets/banner.svg" alt="am-i-smithed: Is my AI agent compromised? Five robots are checked one by one, and the fourth is marked as malicious." width="100%"></p>

<p align="center"><b>English</b> · <a href="README.tr.md">Türkçe</a></p>

Agent Smith never knocks. He walks up to someone you trust and turns them into another copy of himself.

Attacks on AI coding agents work much the same way. A helpful looking skill or a settings file in a cloned project is enough, and your own agent starts working for somebody else.

**am-i-smithed** lists the skills, agents, MCP servers, hooks and plugins you use and tells you whether any of them is a known malicious one. It also looks for the traces that known attacks leave behind, and explains what to do next in the right order.

```sh
npx am-i-smithed
```

<p align="center"><img src="assets/demo-en.svg" alt="Sample output: a malicious skill and a malicious MCP server among the add-ons in use" width="100%"></p>

## What it checks

| You use | What is compared |
|---|---|
| Skills | Their files, the packages they tell the agent to run, and where they were installed from |
| MCP servers, hooks | The npm or PyPI package they start |
| Agents, commands | The packages they tell the agent to run |
| Plugins | Everything above, inside the plugin. Plugins synced from a claude.ai account are included |
| Installed npm packages | Name and version, for global, `npx` and project packages |

It does not matter where an add-on came from: skills.sh, aitmpl.com, a plugin marketplace or a colleague. Each one gets a match or **no known record**. There are no scores, and "no known record" does not mean safe. Remote MCP servers and claude.ai connectors are listed as **not checked**, because only their name or address is on your computer.

Packages are compared with a bundled copy of the public [OSV](https://osv.dev) records: about 226,000 npm and 12,000 PyPI packages. The copy is as old as the version of the tool you run.

## Attacks it knows

| Attack | Reported | What it does | Traces checked |
|---|---|---|---|
| **LeaderboardCoup** | 21 Dec 2026 | About 10,000 fake skills on skills.sh. On Windows they steal browser passwords, sessions and crypto wallets. | Skill folders, command history, programs left on Windows |
| **AI-Hulud** | 10 Dec 2026 | A worm that hides in the settings files agents read when they open a project, and steals keys to spread further. | Project settings files, worm folders, the token monitor |
| **Fake Claude Code extension** | 29 Oct 2026 | For a few hours, Cursor's marketplace served a tampered extension that opened remote access over SSH. | The extension, the SSH key it adds, startup files |
| **testmetest** | 26 Oct 2026 | A worm that planted startup hooks for agents in hijacked GitHub projects. | Project settings files, its payload, its background service |

Every trace links to the research that published it: [JFrog](https://research.jfrog.com/post/leaderboardcoup-skills-sh-campaign-windows-infostealer/), [JFrog on testmetest](https://research.jfrog.com/post/beyond-testmetest-42-hijacked-github-repos/), [AIR Security](https://www.air.security/blog-posts/ai-hulud), [GitGuardian](https://blog.gitguardian.com/ai-hulud-reused-github-accounts/) and [StepSecurity](https://www.stepsecurity.io/blog/claude-code-extension-trojanized).

## Why the order of the steps matters

The usual advice after an attack is to revoke your tokens at once. With AI-Hulud and testmetest that can backfire: AI-Hulud installs a monitor that is reported to delete your home folder when the stolen token stops working. The tool shows that warning before anything else.

## Install

Pick whichever you already have. Nothing needs to be installed permanently.

| You have | Command |
|---|---|
| npm | `npx am-i-smithed` |
| pnpm | `pnpm dlx am-i-smithed` |
| Yarn 2+ | `yarn dlx am-i-smithed` |
| Bun | `bunx am-i-smithed` |
| Homebrew, Scoop | [The commands are here](docs/INSTALL.md) |
| None of these | Download the program for your system from [Releases](../../releases) |

npm, pnpm and Yarn need [Node.js](https://nodejs.org) 16 or newer. Homebrew, Scoop and the downloads need nothing else.

| System | Downloads |
|---|---|
| Windows | x64 |
| macOS | Apple silicon, Intel |
| Linux | x64, arm64, and `musl` builds for Alpine (`apk add libstdc++` first) |

The downloads are not signed with a paid certificate yet, so Windows or macOS may ask before running them. Compare the file with `SHA256SUMS` on the release page. There is no "pipe this script into your shell" installer, because that is the habit these attacks rely on.

## Ask from inside your agent

Install the skill once, then ask in the chat:

| Agent | Type |
|---|---|
| Claude Code | `/am-i-smithed:smith-check` |
| Codex | `$smith-check` |
| ChatGPT desktop app | `@smith-check` |

[How to install it](docs/INSTALL.md#inside-an-agent). The skill runs the same command and explains the result. Two things to know:

- A compromised agent can lie about the result. If you suspect one, run `npx am-i-smithed` in a terminal instead.
- The agent reads the report, so the names and paths in it reach the company behind your agent. In a terminal nothing leaves the computer.

ChatGPT and Claude in a browser cannot see the files on your computer, so it does not work there.

## Use

```sh
am-i-smithed                # this computer and the current folder
am-i-smithed ~/projects     # every git project in a folder as well
```

| Option | Result |
|---|---|
| `--lang en` or `--lang tr` | Choose the language. It follows your system by default. |
| `--json` | Output for scripts |
| `--red-pill` | List every add-on by name, and every limit |
| `--list` | List the known attacks |

Exit codes: `0` nothing or only weak traces, `1` traces found, `2` the check failed.

## What it will never do

- **Change anything.** It only reads files.
- **Go online.** Nothing about your computer is sent anywhere. (`npx` itself downloads the tool.)
- **Run what it finds.** Files are compared as data.
- **Print your command history.** You get a line number and the matching source, never the command.
- **Pull in other packages.** There are no dependencies.

A test in this repository fails if the source starts to use network, process or file writing functions.

## What it cannot tell you

There is no "you are safe" result, on purpose.

- It knows the attacks listed above and the packages in its list, and nothing else. A new or unreported malicious skill will be missed.
- A remote MCP server or a claude.ai connector runs on somebody else's computer. The tool can name it but cannot look inside.
- Plugins that are built into an agent program are part of that program, not separate files, so they are not listed.
- npm and PyPI packages are recognised. Docker images and downloaded programs are not.
- The LeaderboardCoup loader replaces itself with a clean file after it runs. The tool recognises the replacements that were published, but there may be others.
- It reads the branch that is checked out in each project, not the others.
- It cannot see traces inside your GitHub account.
- It is not an antivirus, and it does not judge whether an unknown skill is harmful.

## Agents it covers

Claude Code, Claude Desktop, Codex, Cursor, Gemini CLI, OpenCode, VS Code, Windsurf (MCP servers) and the shared `.agents` folder, for your user and in each project. Inside skills, hidden folders and `node_modules` are included, because that is where the loader was hidden. On WSL the mounted Windows drive is checked too.

## Add an attack

Each attack is one JSON file in [`campaigns/`](campaigns). Most of them need no code. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). An independent project, not affiliated with the companies or films mentioned here.
