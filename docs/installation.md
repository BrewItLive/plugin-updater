# Installation

There are two ways to get these artifacts onto an instance. The update set is the
one to use for a normal install. The individual record imports are useful when
you only want to replace one artifact.

Whichever route you take, you need the `admin` role, and you should do it on a
sub-production instance first.

## Prerequisites

- A ServiceNow instance with the CI/CD API available. This is part of the
  platform and does not need a separate plugin, but the API is disabled on some
  hardened instances, so confirm you can reach `/api/sn_cicd/v1` before you start.
- An integration user that holds the `sn_cicd.sys_ci_automation` role. This is the
  account the REST message authenticates as, and it is what actually performs the
  installs. A dedicated service account is a better idea than a person's login.
- Node.js 18 or newer if you want to build the update set yourself, rather than
  downloading it from a release.

## Option 1: import the update set

1. Build it, or download `plugin-updater-vX.Y.Z-update-set.xml` from a release.

   ```bash
   npm run build
   ```

2. In the instance, go to **System Update Sets > Retrieved Update Sets**.
3. Click **Import Update Set from XML**, choose the file from `dist/`, and upload it.
4. Open the retrieved update set that appears, then click **Preview Update Set**.
5. Resolve anything the preview flags. On a clean instance there should be
   nothing to resolve. If you previously installed the original version of this
   job, see [Replacing an earlier install](#replacing-an-earlier-install).
6. Click **Commit Update Set**.

## Option 2: import the records one at a time

Each file under `src/` is a standalone export. Navigate to the target table's list
view, right click the header, choose **Import XML**, and upload the file. Import
them in this order, because the later records point at the earlier ones:

1. `src/sys_properties/*.xml`
2. `src/sys_script_include/PluginUpdater.xml`
3. `src/sys_rest_message/Plugin_Updater_CICD.xml`
4. `src/sys_rest_message_fn/POST_Plugin_Update.xml`
5. `src/sys_rest_message_fn_headers/*.xml`
6. `src/sysauto_script/Plugin_Updater_Update_Plugins.xml`

## After the import: the credential

The REST message ships with **Authentication type** set to Basic and no profile
attached, because a credential cannot be committed to a public repository. You
have to create one by hand.

1. Go to **System Web Services > Outbound > Basic Auth Configurations**.
2. Create a record, name it something like `Plugin Updater CI/CD`, and enter the
   integration user's username and password.
3. Open **System Web Services > Outbound > REST Message > Plugin Updater CI/CD**.
4. Set **Basic auth profile** to the record you just created, and save.

If your instance uses OAuth for outbound integrations instead, set
**Authentication type** to OAuth 2.0 and attach the appropriate profile. The
script does not care which one you pick, since it only names the message and the
method.

## After the import: the properties

Open **System Properties** (`sys_properties.list`) and filter on
`plugin_updater`. At a minimum, set `plugin_updater.cicd.plugin.query` to the
encoded query that describes which applications are in scope. The job will not
run until you do. [docs/configuration.md](configuration.md) explains every
property and suggests a starting query.

Leave `plugin_updater.dry_run` on `true` for the first few runs.

## Verifying the install

1. Go to **System Definition > Scheduled Jobs** and open **Plugin Updater - Update
   Plugins**.
2. Click **Execute Now**.
3. Go to **System Logs > All** and filter on `[PluginUpdater]`.

With dry run on, you should see a line listing the applications that would be
updated and the payload that would have been sent. If you see the message about
the query property being empty, go back and set it.

You can also drive the script include straight from **System Definition >
Scripts - Background**:

```javascript
var updater = new global.PluginUpdater();
var apps = updater.getOutdatedApps(gs.getProperty('plugin_updater.cicd.plugin.query'));
gs.info(JSON.stringify(updater.buildBatchPayload(apps), null, 2));
```

That shows you the payload without touching the enabled or dry run switches.

## Scheduling it

The job is imported with **Run** set to `On Demand`, so it does nothing until you
trigger it. Once you are happy with what it selects, change **Run** to `Weekly` or
`Monthly` and pick a time well outside business hours. Application installs
restart parts of the platform, so treat this like any other maintenance window.

## Replacing an earlier install

The scheduled job keeps the `sys_id` from the original export, so importing this
update set renames that job in place rather than leaving you with two of them.
The old inline script is replaced by the call into the script include.

Two things are not cleaned up for you, because deleting records on your instance
is not this repository's decision to make:

- The query system property the earlier version read. Copy its value into
  `plugin_updater.cicd.plugin.query`, then delete the old property.
- The REST message the earlier version called. Move its basic auth profile over
  to Plugin Updater CI/CD if you want to reuse the credential, then delete the
  old message and its methods.
