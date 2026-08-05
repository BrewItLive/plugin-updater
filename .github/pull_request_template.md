# What this changes

<!-- A sentence or two on what you changed and why. -->

## Artifacts touched

<!-- Which files under src/, and which ServiceNow records they map to. -->

- [ ] Script Include (`PluginUpdater`)
- [ ] Scheduled Script Execution
- [ ] REST Message, HTTP Method or headers
- [ ] System properties
- [ ] Tooling under `scripts/`
- [ ] Documentation only

## How you tested it

<!--
Which instance and family, and what you ran. If you exercised the job, say
whether dry run was on and what the log showed.
-->

## Checklist

- [ ] `npm test` passes.
- [ ] Any `sys_id` in `src/` is unchanged, so a reinstall updates records in
      place rather than creating duplicates.
- [ ] `sys_created_by` and `sys_updated_by` are `admin`, and `sys_mod_count` is
      `0`.
- [ ] `CHANGELOG.md` has an entry.
- [ ] `docs/` matches the behaviour, particularly if a property was added or
      renamed.
- [ ] No credentials, instance names, customer names or internal hostnames.
