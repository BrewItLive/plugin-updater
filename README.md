# Plugin Updater

A ServiceNow scheduled job that finds installed store applications running behind
their latest published version and asks the CI/CD API to update them in a single
batch.

It started life as one scheduled script execution with the REST message, the
system property and the credential all missing, so the export could not actually
be installed anywhere. This repository fills in the missing pieces and keeps them
under version control, so you can review a change before it reaches an instance.

## What gets installed

| Artifact | Table | Name |
| --- | --- | --- |
| Scheduled Script Execution | `sysauto_script` | Plugin Updater - Update Plugins |
| Script Include | `sys_script_include` | `PluginUpdater` |
| REST Message | `sys_rest_message` | Plugin Updater CI/CD |
| HTTP Method | `sys_rest_message_fn` | POST Plugin Update |
| HTTP Request Headers | `sys_rest_message_fn_headers` | `Content-Type`, `Accept` |
| System Properties | `sys_properties` | six `plugin_updater.*` properties |

Everything lands in the global scope, because the job reads `sys_store_app` and
calls an instance level API.

## How it works

1. The scheduled job runs and calls `new global.PluginUpdater().run()`.
2. `PluginUpdater` checks the `plugin_updater.enabled` switch and reads the
   encoded query from `plugin_updater.cicd.plugin.query`.
3. It queries `sys_store_app` with that query and keeps the applications whose
   `latest_version` differs from the installed `version`.
4. It builds one batch install payload listing those applications and the version
   each should move to.
5. Unless `plugin_updater.dry_run` is on, it POSTs the payload to
   `/api/sn_cicd/v1/app/batch/install` through the Plugin Updater CI/CD REST
   message, and writes the response to the system log.

Nothing is installed synchronously. The CI/CD API accepts the batch and returns a
link you can follow to watch the progress.

## Getting started

```bash
git clone <your fork or remote>
cd plugin-updater
npm run build
```

That writes `dist/plugin-updater-v1.0.0-update-set.xml`, which you import through
**System Update Sets > Retrieved Update Sets > Import Update Set from XML**. The
full walkthrough, including the credential you have to create by hand, is in
[docs/installation.md](docs/installation.md).

Please read [docs/configuration.md](docs/configuration.md) before you let the job
run for real. The query property is empty on purpose, and the job refuses to run
until you fill it in, because an empty query would match every installed
application on the instance.

## Repository layout

```
src/                 One ServiceNow record export per file, grouped by table
scripts/             Build and validation tooling, no dependencies
dist/                Built update set, not committed
docs/                Installation, configuration and troubleshooting
```

`src/` is the source of truth. `dist/` is generated, so treat it as output and
never hand edit it.

## Working on it

```bash
npm run check      # parses the JavaScript inside the <script> fields
npm run build      # assembles the update set from src/
npm run validate   # checks every XML file is well formed (needs Python 3)
npm test           # all three, in that order
```

There are no npm dependencies to install. `npm run validate` shells out to
Python 3 because it gives us a real XML parser for free.

When you change something in an instance and want to bring it back here, export
the single record as XML from the record's context menu and replace the matching
file under `src/`, keeping the existing `sys_id`. That way a reinstall updates
the record already on the instance instead of creating a second copy.

## License

MIT, see [LICENSE](LICENSE).
