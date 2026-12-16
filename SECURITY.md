# Security policy

## Supported versions

The latest released version receives security fixes.

## Reporting a vulnerability

Please do not open a public issue for a vulnerability. Email
[bghub@balnaimi.com](mailto:bghub@balnaimi.com) with:

- the affected version and platform,
- steps to reproduce,
- the impact you expect,
- and any relevant log lines from `logs/soundbox.log`.

You can also use GitHub's private vulnerability reporting from the repository's
**Security** tab when it is available.

## Scope

Soundbox is an offline desktop application. Reports about arbitrary file
reads, writes, or deletions triggered by renderer-controlled IPC input are in
scope, as are path traversal and unsafe handling of backup files or destination
folders. The application deliberately uses local files and does not run a
network service.
