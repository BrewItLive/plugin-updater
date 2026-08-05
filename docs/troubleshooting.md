# Troubleshooting

Start at `sys_log.list` filtered on `[PluginUpdater]`. Almost everything below is
identified by the line the script wrote.

## The job runs but nothing happens

**"Turned off by plugin_updater.enabled"** means the master switch is `false`.
Set it back to `true`.

**"The system property plugin_updater.cicd.plugin.query is empty"** means you
have not set the query yet. This is deliberate, and it is described in
[configuration.md](configuration.md).

**"Every application matched by the query is already on its latest version"**
means the job worked and there was nothing to do. If you expected an update,
check the application in `sys_store_app` and compare **Version** against **Latest
version**. The latest version column is filled in when the instance last talked
to the store, so a stale value means the store connection, not this job.

**"Dry run is on"** means `plugin_updater.dry_run` is `true`. That is the safe
default to install with, but it does mean no request is sent.

## No log lines at all

The job did not run. Open **System Definition > Scheduled Jobs > Plugin Updater -
Update Plugins** and check that it is active, then look at **Run**. It is
imported as `On Demand`, so it only runs when triggered.

If it is scheduled and still silent, check `sys_trigger` for the job's next run
time, and confirm the **Run as** user is still active.

## The request comes back 401 or 403

The credential is the usual cause.

- Confirm the REST message has a **Basic auth profile** attached. The repository
  ships it empty on purpose, and it is easy to forget this step.
- Confirm the integration user holds `sn_cicd.sys_ci_automation`. Without it the
  CI/CD API rejects the call even though the login itself works.
- Confirm the account is not locked out and its password has not expired.
- If `plugin_updater.cicd.base_url` points at another instance, the credential has
  to be valid on that instance.

## The request comes back 404

The endpoint is wrong, or the CI/CD API is not available.

Check what the script built by running this in **Scripts - Background**:

```javascript
gs.info(new global.PluginUpdater().getEndpoint());
```

It should end in `/api/sn_cicd/v1/app/batch/install`. If the host looks wrong,
either `plugin_updater.cicd.base_url` is set to something unexpected, or the
`instance_name` property does not match the instance you are on.

## The request comes back 400

The API did not like the payload. The response body is logged in full and usually
names the offending field. The most common causes are an application `sys_id` the
target instance does not recognise, which happens when
`plugin_updater.cicd.base_url` points at an instance that has a different set of
applications installed, and a `requested_version` that is not actually available
in the store.

Print the payload without sending it:

```javascript
var updater = new global.PluginUpdater();
var apps = updater.getOutdatedApps(gs.getProperty('plugin_updater.cicd.plugin.query'));
gs.info(JSON.stringify(updater.buildBatchPayload(apps), null, 2));
```

## The batch was accepted but nothing was installed

A `2xx` only means the batch was queued. Follow the link in the logged response
body, or open **CI/CD > Progress** in the instance, to see how each package
actually fared. Applications can fail individually for reasons this job has no
say in, such as a dependency that is not installed or a version that has been
withdrawn from the store.

## More applications were selected than expected

The query is the only thing deciding scope. Paste the value of
`plugin_updater.cicd.plugin.query` into the `sys_store_app` list view filter and
look at what comes back. Everything in that list with a `latest_version`
different from its `version` will be included.

Note that the job keeps only the first row it sees per application name, ordered
by name and then version. If an application somehow has more than one row in
`sys_store_app`, the one the job picks is the first by that ordering, and version
ordering here is alphabetical rather than numeric.

## The update set will not commit

Preview errors are almost always a collision with something already on the
instance. The most likely one is the scheduled job from an earlier version, which
shares a `sys_id` with the new job on purpose so that it is renamed rather than
duplicated. Accepting the remote update is the right choice there.

If the preview complains that a referenced record is missing, commit the update
set anyway and then confirm the REST message, its HTTP method and both headers
all exist. Importing the records individually, in the order given in
[installation.md](installation.md), is the reliable fallback.
