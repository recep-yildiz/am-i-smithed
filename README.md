<p align="center"><img src="assets/banner.svg" alt="am-i-smithed: Is my AI agent compromised?" width="100%"></p>

<p align="center"><b>English</b> · <a href="README.tr.md">Türkçe</a></p>

Agent Smith never knocks. He walks up to someone you trust and turns them into another copy of himself.

Attacks on AI coding agents work much the same way. A helpful looking skill or a settings file in a cloned project is enough, and your own agent starts working for somebody else.

**am-i-smithed** looks for the traces that known attacks leave behind, tells you what it found, and explains what to do next in the right order.

```sh
npx github:recep-yildiz/am-i-smithed
```

<p align="center"><img src="assets/demo-en.svg" alt="Sample output: two traces of the LeaderboardCoup campaign and the steps to take" width="100%"></p>

## Attacks it knows

| Attack | Reported | What it does | Traces checked |
|---|---|---|---|
| **LeaderboardCoup** | 21 Dec 2026 | About 10,000 fake skills on skills.sh. On Windows they steal browser passwords, sessions and crypto wallets. | Skill folders, command history, programs left on Windows |
| **AI-Hulud** | 10 Dec 2026 | A worm that hides in the settings files agents read when they open a project, and steals keys to spread further. | Project settings files, worm folders, the token monitor |

Every trace links to the research that published it: [JFrog](https://research.jfrog.com/post/leaderboardcoup-skills-sh-campaign-windows-infostealer/), [AIR Security](https://www.air.security/blog-posts/ai-hulud) and [GitGuardian](https://blog.gitguardian.com/ai-hulud-reused-github-accounts/).

## Why the order of the steps matters

The usual advice after an attack is to revoke your tokens at once. With AI-Hulud that can backfire: it installs a monitor that is reported to delete your home folder when the stolen token stops working. The tool shows that warning before anything else.

## Install

Pick whichever you already have. Nothing needs to be installed permanently.

| You have | Command |
|---|---|
| npm | `npx github:recep-yildiz/am-i-smithed` |
| pnpm | `pnpm dlx github:recep-yildiz/am-i-smithed` |
| Homebrew | `brew tap recep-yildiz/am-i-smithed https://github.com/recep-yildiz/am-i-smithed`<br>`brew install am-i-smithed` |
| Scoop | `scoop install https://raw.githubusercontent.com/recep-yildiz/am-i-smithed/main/bucket/am-i-smithed.json` |
| None of these | Download the program for your system from [Releases](https://github.com/recep-yildiz/am-i-smithed/releases) |

npm and pnpm need [Node.js](https://nodejs.org) 16 or newer. Homebrew, Scoop and the downloads need nothing else.

| System | Downloads |
|---|---|
| Windows | x64 |
| macOS | Apple silicon, Intel |
| Linux | x64, arm64, and `musl` builds for Alpine (`apk add libstdc++` first) |

The downloads are not signed with a paid certificate yet, so Windows or macOS may ask before running them. Compare the file with `SHA256SUMS` on the release page. There is no "pipe this script into your shell" installer, because that is the habit these attacks rely on.

## Use

```sh
am-i-smithed                # this computer and the current folder
am-i-smithed ~/projects     # every git project in a folder as well
```

| Option | Result |
|---|---|
| `--lang en` or `--lang tr` | Choose the language. It follows your system by default. |
| `--json` | Output for scripts |
| `--red-pill` | Also show the limits of the campaigns that had findings |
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

- It knows the attacks listed above and nothing else.
- The LeaderboardCoup loader replaces itself with a clean file after it runs. The tool recognises the replacements that were published, but there may be others.
- It reads the branch that is checked out in each project, not the others.
- It cannot see traces inside your GitHub account.
- It is not an antivirus, and it does not judge whether an unknown skill is harmful.

## Agents it covers

Skills are checked for Claude Code, Codex, Cursor, Gemini CLI, OpenCode and the shared `.agents` folder, for your user and in each project. Hidden folders and `node_modules` are included, because that is where the loader was hidden. On WSL the mounted Windows drive is checked too.

## Add an attack

Each attack is one JSON file in [`campaigns/`](campaigns). Most of them need no code. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). An independent project, not affiliated with the companies or films mentioned here.
