# Contributing

A tool like this is only as good as what it knows. Most ways to help need no code:

| You noticed | What to do |
|---|---|
| A published attack that is missing | [Report the attack](../../issues/new?template=attack.yml) with a link to a public report, or [add it yourself](#add-an-attack) |
| Something harmless is reported, or something known is missed | [Report the result](../../issues/new?template=wrong-result.yml) |
| An agent whose skills, servers or projects are not found | [Describe the agent](../../issues/new?template=agent.yml), or [add it yourself](#add-an-agent) |
| A malicious npm or PyPI package | Report it to the [OpenSSF list](https://github.com/ossf/malicious-packages). The daily refresh brings it here |
| A vulnerability in this tool | Report it [privately](SECURITY.md) |

For a larger change, please open an issue first, so that nobody writes code that does not fit.

## The rules

1. **Read only, no network, no dependencies.** The tool never changes, starts or sends anything. Tests enforce this.
2. **Never "safe".** The answers are a match, no known record, or not checked. There are no scores, and what could not be checked is always named.
3. **Every trace has a public source.** A suspicion about a person or a project is not enough.
4. **No malware samples**, not even in an issue. Tests use harmless text that carries the same marker.
5. **Every claim has a test.** This includes the README.
6. **A rule is better than a list of names.** Agents, for example, are recognised by what their folder holds, so the next one works without a change.
7. **Plain text, nothing personal.** This holds for files, commits, and the title and text of a pull request:
   - no signature or advertising lines that a tool adds, and no links to private sessions
   - no long dashes, curly quotes, ellipsis characters or arrows. Use `-`, `"`, `'` and `...`
   - no e-mail addresses, user names in paths, keys or private project names. Commit with the [noreply address](https://github.com/settings/emails) of your GitHub account

An automatic check refuses most of rule 7. Try it with `node scripts/check-text.js main..HEAD`.

## How it stays current

| What gets old | How it is refreshed | Who |
|---|---|---|
| Malicious packages | A [daily job](data/README.md) rebuilds the list and refuses a broken one | Automatic |
| The list inside the npm package | A new version. The output warns when the list is older than 30 days | Owner, about once a month |
| Attacks | One file in `campaigns/` for each, from a public report | Everybody |
| Agents | Unknown ones are found by their folder. A new way to store projects or settings needs a change | Everybody |
| The page for the browser | Built from the same code and lists | Automatic, once it is turned on |

GitHub [stops scheduled jobs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows) of a public repository after 60 days without activity. If the list has not changed for a few days, the owner turns the job on again under Actions.

What happens to a pull request that adds a trace:

1. Automatic checks: the file is complete, every trace names a public report, the report exists, no entry covers a host that honest projects share, and nothing else in the tool breaks.
2. The owner of the repository reads the report and decides.

## Add an attack

1. Create `campaigns/<id>.json`. An existing file is the best starting point.
2. Add only traces that a named researcher or vendor has published, and link the page in `source`.
3. Write every text in English and Turkish. If you know only one, open the pull request and ask for help with the other.
4. Run `npm test`, and `node scripts/check-sources.js <id>` to compare the traces with the report.

### Campaign fields

| Field | Meaning |
|---|---|
| `summary` | One or two sentences for someone who has never heard of the attack |
| `warning` | Optional. Shown before everything else when a wrong first step could do harm |
| `checks` | The traces to look for |
| `steps` | What to do, for each stage used in `checks` |
| `limits` | What these checks can miss |
| `references` | The original reports, most important first |

### Check fields

| Field | Meaning |
|---|---|
| `type` | See the table below |
| `os` | `windows`, `macos`, `linux`. Linux with a mounted Windows drive also runs the `windows` checks |
| `strength` | `strong`: hard to explain in any other way. `medium`: needs a closer look. `weak`: may well be harmless |
| `shows` | `present`: the file is there. `installed`: it was added to an agent. `ran`: it was executed |
| `scope` | `repo` looks in project folders, `computer` at the listed `paths`. Without it, file checks look in skill folders and path checks on the computer |

| Type | Finds | Own fields |
|---|---|---|
| `path_exists` | A file or folder | `paths` with `~/`, `%LOCALAPPDATA%/`, `%APPDATA%/` or `C:/`, one `*` per folder name, optional `min_size_bytes` |
| `file_contains` | Files that hold every listed text | `names` or `paths`, `contains_all` |
| `file_sha256` | Exact copies of known files | `names` or `paths`, `sha256`. Without names, every file of a skill is compared |
| `git_blob_sha1` | Exact copies, by git blob id | `blobs` |
| `shell_history` | Commands that name a known source | `sources_file`, one host, `owner/repo` or unusual skill name per line. A short list can be in `sources` |
| `install_records` | Known sources in the records that skill and plugin installers keep | `sources_file` |
| `addon_sources` | Known sources inside the files and commands of add-ons. `medium` in documents | `sources_file` |
| `package_use` | Add-ons and commands that run a package from the [malicious package list](data/README.md) | none |
| `installed_packages` | Installed npm and Python packages from the same list | none |
| `project_packages` | Packages in lockfiles from the same list | none |

Match complete names. A common suffix or a popular skill name also belongs to honest projects.

## Add an agent

First run `npx am-i-smithed --details`. An agent that keeps skills or MCP servers in a hidden folder is found without any change, and is listed under "agent folders". What can still be missing:

| Missing | Where to add it |
|---|---|
| Its projects | `PROJECT_RECORDS` in `src/places.js`, and a reader in `src/projects.js` if the file has a new form |
| An environment variable that moves its folder | `movedFolders` in `src/places.js` |
| A folder or file with an unusual name | `AGENT_DIRS` or `CONFIG_FILES` in `src/places.js` |

Take the form of the files from the real program, not from memory, and add it to the tables in `test/projects.test.js` and `test/evidence.test.js`.

## Change the code

| File | Job |
|---|---|
| `src/cli.js` | Options and exit codes |
| `src/scan.js` | Runs the checks and builds the report |
| `src/campaigns.js` | Reads the campaign files |
| `src/checks.js` | One function per check type |
| `src/inventory.js` | Lists the skills, agents, commands, plugins, MCP servers and hooks in use |
| `src/discover.js` | Recognises the folders of agents, also of unknown ones |
| `src/config.js` | Reads MCP servers and hooks from settings files |
| `src/toml.js` | Reads settings in TOML |
| `src/examine.js` | What one add-on runs, and what of it cannot be checked |
| `src/lockfiles.js` | Reads the lockfiles of package managers |
| `src/commands.js` | Finds the packages that a command runs |
| `src/unwrap.js` | Joins, fills in and decodes text before commands are searched in it |
| `src/packages.js` | Compares packages with the malicious package list |
| `src/projects.js` | Finds the projects that agents remember |
| `src/sqlite.js` | Reads the project lists that agents keep in a database |
| `src/places.js` | Where agents, shells and Windows keep their files |
| `src/files.js` | Read-only disk access, and a record of what could not be read |
| `src/changes.js` | Compares a report with an earlier one |
| `src/render.js`, `src/text.js` | Output for people |
| `web/`, `scripts/build-page.js` | The page for the browser, which runs the code in `src/` on files in memory |
| `scripts/build.js` | Standalone programs for every system |
| `scripts/update-packages.js` | Refreshes the malicious package list |
| `scripts/check-sources.js` | Compares campaigns with the reports they name |
| `scripts/check-release.js` | Stops a release that is not ready |
| `scripts/check-text.js` | Checks the text of files, commits and pull requests, see rule 7 |
| `plugin/` | The skill that runs the tool from inside an agent |
| `scripts/pictures.js` | Draws the sample output in the README |
| `scripts/packages.js` | Homebrew formula and Scoop manifest |

Run `npm run lint` and `npm test` before you open a pull request. If you change `web/`, also run `npm run page` and try the page. New text for people is needed in English and Turkish. If you know only one, ask for help with the other in the pull request.

## Release

1. Update `CHANGELOG.md` and refresh the [malicious package list](data/README.md).
2. Set the new version in `package.json` and its date in `CHANGELOG.md`, and merge it.
3. Publish a release with a matching new tag, for example `v0.6.0`, or push the tag yourself.
4. Publish the package on npm: run `npm publish`, or approve the version there if GitHub offers it (see below).
5. Merge the branch `packages`, which holds the new Homebrew formula and Scoop manifest.
6. Set the same version in `plugin/.claude-plugin/plugin.json` and the skill, and update the skill for what is new. A test fails if the plugin names a version without a release date, because people get the plugin from `main`.

The `release` workflow builds every program, tries them on Linux, Alpine, macOS and Windows, installs them with Homebrew and Scoop, and only then adds them to the release. Do not edit `Formula/` and `bucket/` by hand.

### Publish on npm from GitHub

This is off until the owner turns it on. No token is needed.

1. On npmjs.com, open the settings of the package and add a trusted publisher: GitHub Actions, this repository, workflow `release.yml`.
2. In the settings of this repository, add the Actions variable `NPM_PUBLISH` with the value `stage`.

From then on a tag offers the version to npm, and it is published when the owner approves it there with a second factor. Once this repository is public, npm also shows which commit the package was built from.
