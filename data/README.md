# Malicious package list

`malicious-packages.txt.gz` holds the names and versions of npm and PyPI packages that are recorded as malicious in the [OSV](https://osv.dev) database. Nothing else from the records is included. The format is described in `src/packages.js`.

## Refresh it

Download the two exports into an empty folder and build the list:

```sh
mkdir osv
curl -o osv/npm.zip https://osv-vulnerabilities.storage.googleapis.com/npm/all.zip
curl -o osv/PyPI.zip https://osv-vulnerabilities.storage.googleapis.com/PyPI/all.zip
node scripts/update-packages.js osv
```

A `?` in the list marks a name that is recorded as fully malicious while npm still serves real versions of it. Those are reported as a weak match only.

## Sources

- [OpenSSF Malicious Packages](https://github.com/ossf/malicious-packages), Apache License 2.0
- [GitHub Advisory Database](https://github.com/github/advisory-database), CC BY 4.0

The names and versions were extracted and converted to a shorter format.
