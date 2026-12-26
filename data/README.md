# Malicious package list

`malicious-packages.txt.gz` holds the names and versions of npm and PyPI packages that are recorded as malicious in the [OSV](https://osv.dev) database. Nothing else from the records is included. The format is described in `src/packages.js`.

## Fresh lists

A daily job builds the list and puts it in the branch `package-list` of this repository. Each version on npm comes with the list of its release day, and the output warns when that is more than 30 days old. To use a newer one without waiting for a version, download the file from that branch and run:

```sh
am-i-smithed --package-list malicious-packages.txt.gz
```

The tool never downloads it by itself, because it does not use the network at all.

## Build it yourself

Download the two exports into an empty folder and build the list:

```sh
mkdir osv
curl -o osv/npm.zip https://osv-vulnerabilities.storage.googleapis.com/npm/all.zip
curl -o osv/PyPI.zip https://osv-vulnerabilities.storage.googleapis.com/PyPI/all.zip
node scripts/update-packages.js osv
```

The script refuses a list from which more than 2% of the names have disappeared.

A `?` in the list marks a name that is recorded as fully malicious while npm still serves real versions of it. Those are reported as a weak match only.

## Sources

- [OpenSSF Malicious Packages](https://github.com/ossf/malicious-packages), Apache License 2.0
- [GitHub Advisory Database](https://github.com/github/advisory-database), CC BY 4.0

The names and versions were extracted and converted to a shorter format.
