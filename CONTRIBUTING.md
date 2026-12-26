# Contributing

You do not need to write code to help. [Report an attack](../../issues/new?template=attack.yml) with a link to a public report, and somebody can turn it into a campaign file.

What happens to a pull request that adds a trace:

1. Automatic checks: the file is complete, every trace names a public report, the report exists, no entry covers a host that honest projects share, and nothing else in the tool breaks.
2. The owner of the repository reads the report and decides.

A malicious npm or PyPI package does not need a campaign. Report it to the [OpenSSF list](https://github.com/ossf/malicious-packages), and the daily refresh brings it here.

## Add an attack

1. Create `campaigns/<id>.json`. An existing file is the best starting point.
2. Add only traces that a named researcher or vendor has published, and link the page in `source`.
3. Write every text in English and Turkish. If you know only one, open the pull request and ask for help with the other.
4. Run `npm test`, and `node scripts/check-sources.js <id>` to compare the traces with the report.

Never add malware samples. Tests use harmless text that carries the same marker.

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
| `shell_history` | Commands that name a known source | `sources_file`, one host or `owner/repo` per line |
| `install_records` | Known sources in the records that skill and plugin installers keep | `sources_file` |
| `addon_sources` | Known sources inside the files and commands of add-ons. `medium` in documents | `sources_file` |
| `package_use` | Add-ons and commands that run a package from the [malicious package list](data/README.md) | none |
| `installed_packages` | Installed npm and Python packages from the same list | none |
| `project_packages` | Packages in lockfiles from the same list | none |

Match complete names. A common suffix or a popular skill name also belongs to honest projects.

## Change the code

| File | Job |
|---|---|
| `src/cli.js` | Options and exit codes |
| `src/scan.js` | Runs the checks and builds the report |
| `src/checks.js` | One function per check type |
| `src/inventory.js` | Lists the skills, agents, commands, plugins, MCP servers and hooks in use |
| `src/config.js` | Reads MCP servers and hooks from settings files |
| `src/examine.js` | What one add-on runs, and what of it cannot be checked |
| `src/lockfiles.js` | Reads the lockfiles of package managers |
| `src/commands.js` | Finds the packages that a command runs |
| `src/unwrap.js` | Joins, fills in and decodes text before commands are searched in it |
| `src/packages.js` | Compares packages with the malicious package list |
| `src/projects.js` | Finds the projects that agents remember |
| `src/sqlite.js` | Reads the project lists that agents keep in a database |
| `src/places.js` | Where agents, shells and Windows keep their files |
| `src/files.js` | Read-only disk access, and a record of what could not be read |
| `src/render.js`, `src/text.js` | Output for people |
| `scripts/build.js` | Standalone programs for every system |
| `scripts/update-packages.js` | Refreshes the malicious package list |
| `scripts/check-sources.js` | Compares campaigns with the reports they name |
| `scripts/check-release.js` | Stops a release that is not ready |
| `plugin/` | The skill that runs the tool from inside an agent |
| `scripts/pictures.js` | Draws the sample output in the README |
| `scripts/packages.js` | Homebrew formula and Scoop manifest |

Run `npm run lint` and `npm test` before you open a pull request. Every claim in the README needs a test in `test/evidence.test.js`.

The rules: read only, no network, no dependencies, and never report "safe".

## Release

1. Update `CHANGELOG.md` and refresh the [malicious package list](data/README.md).
2. Set the new version in `package.json` and its date in `CHANGELOG.md`, and merge it.
3. Publish a release with a matching new tag, for example `v0.6.0`, or push the tag yourself.
4. Publish the package on npm: run `npm publish`, or approve the version there if GitHub offers it (see below).
5. Set the same version in `plugin/.claude-plugin/plugin.json` and the skill, and update the skill for what is new. A test fails if the plugin names a version without a release date, because people get the plugin from `main`.

The `release` workflow builds every program, tries them on Linux, Alpine, macOS and Windows, installs them with Homebrew and Scoop, and only then adds them to the release. Do not edit `Formula/` and `bucket/` by hand.

### Publish on npm from GitHub

This is off until the owner turns it on. No token is needed.

1. On npmjs.com, open the settings of the package and add a trusted publisher: GitHub Actions, this repository, workflow `release.yml`.
2. In the settings of this repository, add the Actions variable `NPM_PUBLISH` with the value `stage`.

From then on a tag offers the version to npm, and it is published when the owner approves it there with a second factor. Once this repository is public, npm also shows which commit the package was built from.
