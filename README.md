# Plugin Updater

A ServiceNow scheduled job that finds installed store applications running behind
their latest published version and asks the CI/CD API to update them in a single
batch.

It started life as one scheduled script export that referenced a REST message, a
system property and a credential that were never shipped with it, so it could not
actually be installed anywhere. [plugin-update-job.xml](plugin-update-job.xml)
holds the job and everything it needs, in one file.

That file is the whole repository, alongside a licence and this README. There is
no build step, nothing to install locally, and no update set to generate. You
download the XML and import it.

## What is in the file

| Table | Record |
| --- | --- |
| `sys_properties` | `plugin_updater.cicd.plugin.query` |
| `sys_rest_message` | Plugin Updater CI/CD |
| `sys_rest_message_fn` | POST Plugin Update |
| `sys_rest_message_fn_headers` | `Content-Type`, `Accept` |
| `sysauto_script` | Plugin Updater - Update Plugins |

Everything lands in the global scope, because the job reads `sys_store_app` and
calls an instance level API.

## How it works

1. The job reads the encoded query from `plugin_updater.cicd.plugin.query`.
2. It queries `sys_store_app` with that query and keeps the applications whose
   `latest_version` differs from the installed `version`.
3. It builds one batch install payload listing those applications and the version
   each should move to.
4. It POSTs the payload to `/api/sn_cicd/v1/app/batch/install` through the Plugin
   Updater CI/CD REST message, and writes the response to the system log.

Nothing is installed synchronously. The CI/CD API accepts the batch and returns a
link you can follow to watch the progress.

## Installing it

You need the `admin` role, and you should do this on a sub-production instance
first.

[plugin-update-job.xml](plugin-update-job.xml) is a plain record export rather
than an update set, so it goes in through **Import XML**. Open any list view,
right click the column header, choose **Import XML**, and pick the file. It holds
six records across five tables and the importer places each one by the table it
names, so it does not matter which list you start from.

**System Update Sets > Retrieved Update Sets** will not accept this file. That
menu expects an update set export, and nothing here produces one.

Then do the two things that cannot live in a repository.

### The credential

The REST message ships with **Authentication type** set to Basic and no profile
attached, because a credential should not be committed anywhere.

1. Go to **System Web Services > Outbound > Basic Auth Configurations** and
   create a record for an integration user that holds the
   `sn_cicd.sys_ci_automation` role. That account is what actually performs the
   installs, so a dedicated service account is a better idea than a person's
   login.
2. Open **System Web Services > Outbound > REST Message > Plugin Updater CI/CD**,
   set **Basic auth profile** to that record, and save.

If your instance uses OAuth for outbound integrations, set **Authentication
type** to OAuth 2.0 and attach the appropriate profile instead. The script only
names the message and the method, so it does not care which you pick.

### The query

Set `plugin_updater.cicd.plugin.query` to an encoded query against
`sys_store_app`. It decides which applications the job is allowed to consider,
and the job refuses to run while it is empty, because an empty query matches
every installed application.

The easiest way to write one is to build the filter in the `sys_store_app` list
view, then right click the breadcrumb and choose **Copy query**. Some starting
points:

```
# One named application
name=Integration Hub Runtime

# Everything from one vendor, still active
active=true^vendor_nameSTARTSWITHAcme

# A short explicit list, which is the safest option in production
nameINIntegration Hub Runtime,Agile Development,Test Management
```

Filtering on `latest_version` is unnecessary, since the script already skips
anything already on its latest version.

## Configuring it

Three variables at the top of the job's script cover the rest:

| Variable | Default | What it does |
| --- | --- | --- |
| `DRY_RUN` | `false` | When `true`, logs the payload and sends nothing |
| `LOAD_DEMO_DATA` | `false` | Passed through on every package in the batch |
| `BATCH_NAME` | `Update Apps` | How the run shows up in the CI/CD progress records |

Set `DRY_RUN` to `true` and run the job a few times before you let it send
anything for real. Leave `LOAD_DEMO_DATA` off on any instance that matters.

The job is imported with **Run** set to `On Demand`, so it does nothing until you
press **Execute Now**. Once you trust what it selects, change **Run** to `Weekly`
or `Monthly` and pick a time outside business hours, because application installs
restart parts of the platform.

**Run as** is the System Administrator user, which needs read access to
`sys_store_app` and permission to execute the outbound REST message. Note that
this is not the account that performs the install. That is the credential on the
REST message.

## Checking on it

Every line the job writes is prefixed with `[PluginUpdater]`, so `sys_log.list`
filtered on that string gives you the whole history.

| What you see | Means |
| --- | --- |
| "The system property ... is empty" | The query is not set yet |
| "Every application matched by the query is already on its latest version" | It worked, there was nothing to do |
| "Found N application(s) to update" | Followed by the payload |
| "Dry run is on" | `DRY_RUN` is still `true` |
| "The batch install was accepted" | With the status and body |
| "The batch install was rejected" | With the status and body |

A `401` or `403` almost always means the basic auth profile is missing from the
REST message, or the integration user does not hold
`sn_cicd.sys_ci_automation`. A `2xx` only means the batch was queued, so follow
the link in the logged body to see whether the installs themselves succeeded.

If nothing is logged at all, the job did not run. Check that it is active and
look at **Run**, which is `On Demand` out of the box.

## Notes on the script

- It keeps only the first row it sees per application name, ordered by name and
  then version. Version ordering here is alphabetical rather than numeric.
- An application with an empty `latest_version` is skipped rather than sent with
  no requested version.
- Server side ServiceNow runs a Rhino based engine, so the script stays in ES5.

If you change the job in an instance and want the change back here, export the
record as XML and replace the matching block in `plugin-update-job.xml`, keeping
the existing `sys_id`. A new `sys_id` creates a second record on reinstall
instead of updating the one already there.

## License

MIT, see [LICENSE](LICENSE).
