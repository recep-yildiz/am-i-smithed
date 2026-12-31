# Check regularly

New attacks are published every week, and so are updates of the skills you already use. A regular check compares each run with the one before and shows only what is new: add-ons that were added, changed or removed, and new matches.

The tool itself never writes a file. The three commands below keep the last report in `~/.am-i-smithed`, and am-i-smithed only reads it.

## Without an agent

This is the most reliable way. It costs nothing, and a compromised agent cannot hide the result. Save it as `smith-watch.sh`:

```sh
#!/bin/sh
mkdir -p ~/.am-i-smithed && cd ~/.am-i-smithed || exit 2
npx --yes am-i-smithed@0.9.0 --json > new.json
[ -s new.json ] || exit 2
npx --yes am-i-smithed@0.9.0 --since last.json
result=$?
mv new.json last.json
exit $result
```

The first run shows the whole report, because there is nothing to compare it with. Then let your system run it, for example with cron every Monday at 9, and read the result in `result.txt`:

```
0 9 * * 1 sh ~/smith-watch.sh > ~/.am-i-smithed/result.txt 2>&1
```

cron does not know your shell settings. If it cannot find `npx`, put its folder in front of the line, as in `PATH=/usr/local/bin:$PATH`.

## With an agent

After [installing the plugin](INSTALL.md), ask your agent to check this computer every week with smith-watch. The task has to run on your own computer. A task in the cloud cannot see your files.

| Program | What to know |
|---|---|
| Claude, desktop app | A [local scheduled task](https://code.claude.com/docs/en/desktop-scheduled-tasks) runs while the app is open. Click **Run now** once and allow the commands, or the task stops and waits for you |
| ChatGPT, desktop app | A [scheduled task](https://learn.chatgpt.com/docs/automations.md) on a local project works while the app is open. The network is off by default, so `npx` needs a rule that allows it |

## The version

The commands name one version on purpose. A task that always runs the newest one would also run it if somebody took over the npm package. Raise the number yourself when a new version is out: the output warns when the package list is more than 30 days old. To renew only the list, see [fresh lists](../data/README.md#fresh-lists).

## Limits

- Somebody who can write to your home folder can also change the last report. A match is still shown as long as it is there, only the comparison can be fooled.
- An MCP server or a hook of which only the address or an option changed is not noticed.
- Skills that write into their own folder show up as changed each time.
