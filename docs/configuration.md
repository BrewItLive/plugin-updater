# Configuration

Everything the job does is driven by six system properties in the
`plugin_updater` family. You can find them all at `sys_properties.list` by
filtering the name on `plugin_updater`. All six are readable and writable by
`admin` only.

## The properties

### `plugin_updater.cicd.plugin.query`

**Type:** string. **Default:** empty. **Required.**

An encoded query run against `sys_store_app`. It decides which applications the
job is allowed to consider. The job stops and logs an error while this is empty,
because an empty query matches every installed application, and the job would
then try to update all of them.

The easiest way to write one is to build the filter in the `sys_store_app` list
view, then right click the breadcrumb and choose **Copy query**.

Some queries to start from:

```
# One named application
name=Integration Hub Runtime

# Everything from one vendor, still active
active=true^vendor_nameSTARTSWITHAcme

# A short explicit list, which is the safest option in production
nameINIntegration Hub Runtime,Agile Development,Test Management
```

Filtering on `latest_version` is unnecessary. The script already skips anything
whose installed version matches the latest published version.

### `plugin_updater.enabled`

**Type:** boolean. **Default:** `true`.

The master switch. Setting this to `false` makes the job log a line and return
without doing anything. Reach for this when you want to stop the job in a hurry
but keep the schedule intact, which is easier to explain in a change record than
deactivating the job itself.

### `plugin_updater.dry_run`

**Type:** boolean. **Default:** `false`.

When `true`, the job works out which applications are behind and writes the
payload to the system log, but never calls the CI/CD API. Turn this on after
install, run the job a few times, read the log, and only turn it off once the
list looks like what you expected.

The shipped default is `false` so that a normal install behaves the way the
original job did. Setting it to `true` yourself is the recommended first move.

### `plugin_updater.cicd.base_url`

**Type:** string. **Default:** empty.

The base URL of the instance whose CI/CD API you want to call, for example
`https://myinstance.service-now.com`. Leave it empty and the job builds the URL
from the `instance_name` property, which is what you want when the job updates
the instance it is running on.

Set it when you want one instance to drive updates on another. The credential on
the REST message has to be valid on the target instance, not the one running the
job. A trailing slash is fine, since the script strips it.

### `plugin_updater.load_demo_data`

**Type:** boolean. **Default:** `false`.

Passed through as `load_demo_data` on every package in the batch. Leave it
`false` on any instance that matters. There is no way to ask for demo data on
some applications and not others, since it is one flag for the whole run.

### `plugin_updater.batch_name`

**Type:** string. **Default:** `Update Apps`.

The name given to the batch install request. It is how the run shows up in the
CI/CD progress records, so a name that says which instance or which window this
came from is worth the small effort.

## The scheduled job

**System Definition > Scheduled Jobs > Plugin Updater - Update Plugins**

It ships with **Run** set to `On Demand`, so it only runs when you press
**Execute Now**. Change it to `Weekly` or `Monthly` once you trust it.

**Run as** is set to the System Administrator user. The job needs read access to
`sys_store_app` and permission to execute the outbound REST message, so any
account you swap in needs both.

Note that the account the job runs as is not the account that performs the
install. That is the credential attached to the REST message, which is covered in
[installation.md](installation.md).

## What gets logged

Every line the script writes is prefixed with `[PluginUpdater]`, so
`sys_log.list` filtered on that string gives you the whole history.

| Situation | Level | What you see |
| --- | --- | --- |
| Switched off | Info | A note naming the `plugin_updater.enabled` property |
| Query property empty | Error | An explanation of why the run was stopped |
| Nothing to do | Info | A note that everything is on its latest version |
| Applications found | Info | The count, then `name -> version` for each one |
| Dry run | Info | The payload that would have been sent |
| Request accepted | Info | The HTTP status and response body |
| Request rejected | Error | The HTTP status and response body |
| Request threw | Error | The exception message |

The response body on a successful call contains a link to the progress record.
Follow it to see whether the installs themselves succeeded, because a `202` only
means the batch was accepted.
