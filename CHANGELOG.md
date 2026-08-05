# Changelog

This project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-08-05

The first release. It takes the original single scheduled script export and turns
it into something that can actually be installed and reviewed.

### Added

- A `PluginUpdater` script include holding all of the logic, so it can be called
  from a background script and read without opening a scheduled job record.
- The REST message, HTTP method and two request headers the original script
  referenced but never shipped, so the outbound call has something to resolve.
- Six `plugin_updater.*` system properties covering the query, a master switch, a
  dry run mode, an optional base URL, the demo data flag and the batch name.
- A dry run mode, which logs the payload instead of sending it.
- A guard that stops the run when the query property is empty, because an empty
  encoded query matches every installed application.
- Error handling around the REST call, and log lines that distinguish an accepted
  batch from a rejected one.
- Build tooling that assembles an importable update set from the individual
  record exports, plus checks for XML well formedness and JavaScript syntax.
- Installation, configuration and troubleshooting documentation.

### Changed

- Every artifact was renamed away from the original organisation specific prefix.
  The job is now `Plugin Updater - Update Plugins`, the REST message is
  `Plugin Updater CI/CD`, and the query property is
  `plugin_updater.cicd.plugin.query`.
- The scheduled job keeps its original `sys_id`, so installing this renames the
  existing job in place instead of leaving two behind.
- The batch name and the demo data flag are properties rather than values fixed
  in the script.
- Serialisation moved from the deprecated `new global.JSON().encode()` to
  `JSON.stringify()`.

### Fixed

- An application could appear more than once in the payload. The original marked
  a name as seen only when that row was out of date, so an application with more
  than one row in `sys_store_app` could be evaluated repeatedly. Each name is now
  marked as seen on the first row, whatever its version.
- An application with an empty `latest_version` was treated as out of date and
  sent with no requested version. It is now skipped.

[1.0.0]: https://github.com/steven-neidich/plugin-updater/releases/tag/v1.0.0
