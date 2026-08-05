#!/usr/bin/env node
'use strict';

/**
 * Builds a single importable update set XML out of the individual record
 * exports under src/.
 *
 * The output is a sys_remote_update_set record followed by one sys_update_xml
 * record per artifact, which is exactly what "Retrieved Update Sets > Import
 * Update Set from XML" expects. Run it with `npm run build`.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');

const pkg = require(path.join(ROOT, 'package.json'));

// Order matters: the commit replays these in sequence, so a record has to come
// after anything it points at.
const TABLE_ORDER = [
    'sys_properties',
    'sys_script_include',
    'sys_rest_message',
    'sys_rest_message_fn',
    'sys_rest_message_fn_headers',
    'sysauto_script'
];

// Shown in the "Type" column when an admin previews the update set.
const TABLE_LABELS = {
    sys_properties: 'System Property',
    sys_script_include: 'Script Include',
    sys_rest_message: 'REST Message',
    sys_rest_message_fn: 'HTTP Method',
    sys_rest_message_fn_headers: 'HTTP Request Header',
    sysauto_script: 'Scheduled Script Execution'
};

function timestamp() {
    const d = process.env.BUILD_DATE ? new Date(process.env.BUILD_DATE) : new Date();
    if (isNaN(d.getTime())) {
        throw new Error('BUILD_DATE is not a date this script can read: ' + process.env.BUILD_DATE);
    }
    return d.toISOString().replace('T', ' ').replace(/\..*$/, '');
}

function deterministicSysId(seed) {
    return crypto.createHash('md5').update(seed).digest('hex');
}

function escapeXml(value) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function listSourceFiles(dir) {
    const found = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            found.push(...listSourceFiles(full));
        } else if (entry.name.endsWith('.xml')) {
            found.push(full);
        }
    }
    return found.sort();
}

function readRecord(file) {
    const raw = fs.readFileSync(file, 'utf8');
    const unwrapped = raw.match(/<unload[^>]*>([\s\S]*)<\/unload>/);
    if (!unwrapped) {
        throw new Error(file + ' does not look like a ServiceNow export: no <unload> element.');
    }

    const record = unwrapped[1].trim();
    const table = (record.match(/^<([A-Za-z0-9_]+)[\s>]/) || [])[1];
    const sysId = (record.match(/^<sys_id>([^<]+)<\/sys_id>$/m) || [])[1];
    const targetName = (record.match(/^<sys_name>([^<]*)<\/sys_name>$/m) || [])[1];

    if (!table || !sysId || targetName === undefined) {
        throw new Error(file + ' is missing a record element, a top level <sys_id> or a <sys_name>.');
    }
    if (!TABLE_LABELS[table]) {
        throw new Error(file + ' targets ' + table + ', which is not in TABLE_LABELS. Add it there first.');
    }
    if (!/^[0-9a-f]{32}$/.test(sysId)) {
        throw new Error(file + ' has a sys_id that is not 32 hexadecimal characters: ' + sysId);
    }

    return { file, table, sysId, targetName, record };
}

function updateXmlEntry(item, updateSetSysId, updateSetName, now) {
    const name = item.table + '_' + item.sysId;
    const payload = '<record_update table="' + item.table + '">' + item.record + '</record_update>';

    return [
        '<sys_update_xml action="INSERT_OR_UPDATE">',
        '<action>INSERT_OR_UPDATE</action>',
        '<application display_value="Global">global</application>',
        '<category>customer</category>',
        '<comments/>',
        '<name>' + name + '</name>',
        '<payload>' + escapeXml(payload) + '</payload>',
        '<payload_hash/>',
        '<remote_update_set display_value="' + escapeXml(updateSetName) + '">' + updateSetSysId + '</remote_update_set>',
        '<replace_on_upgrade>false</replace_on_upgrade>',
        '<sys_created_by>admin</sys_created_by>',
        '<sys_created_on>' + now + '</sys_created_on>',
        '<sys_id>' + deterministicSysId('sys_update_xml:' + name) + '</sys_id>',
        '<sys_recorded_at/>',
        '<sys_updated_by>admin</sys_updated_by>',
        '<sys_updated_on>' + now + '</sys_updated_on>',
        '<table>' + item.table + '</table>',
        '<target_name>' + escapeXml(item.targetName) + '</target_name>',
        '<type>' + TABLE_LABELS[item.table] + '</type>',
        '<update_domain>global</update_domain>',
        '<update_guid/>',
        '<update_guid_history/>',
        '<view/>',
        '</sys_update_xml>'
    ].join('\n');
}

function build() {
    const now = timestamp();
    const updateSetName = 'Plugin Updater v' + pkg.version;
    const updateSetSysId = deterministicSysId('sys_remote_update_set:' + updateSetName);

    const items = listSourceFiles(SRC).map(readRecord);
    items.sort((a, b) => {
        const byTable = TABLE_ORDER.indexOf(a.table) - TABLE_ORDER.indexOf(b.table);
        return byTable !== 0 ? byTable : a.targetName.localeCompare(b.targetName);
    });

    const duplicates = items
        .map((item) => item.sysId)
        .filter((sysId, index, all) => all.indexOf(sysId) !== index);
    if (duplicates.length) {
        throw new Error('Two records share a sys_id, which would make them overwrite each other: ' + duplicates.join(', '));
    }

    const remoteUpdateSet = [
        '<sys_remote_update_set action="INSERT_OR_UPDATE">',
        '<application display_value="Global">global</application>',
        '<application_name>Global</application_name>',
        '<application_scope>global</application_scope>',
        '<application_version/>',
        '<collisions/>',
        '<commit_date/>',
        '<deleted/>',
        '<description>' + escapeXml(pkg.description) + '</description>',
        '<inserted/>',
        '<name>' + escapeXml(updateSetName) + '</name>',
        '<origin_sys_id/>',
        '<parent/>',
        '<release_date>' + now.slice(0, 10) + '</release_date>',
        '<remote_base_url/>',
        '<remote_sys_id>' + updateSetSysId + '</remote_sys_id>',
        '<state>loaded</state>',
        '<summary/>',
        '<sys_class_name>sys_remote_update_set</sys_class_name>',
        '<sys_created_by>admin</sys_created_by>',
        '<sys_created_on>' + now + '</sys_created_on>',
        '<sys_id>' + updateSetSysId + '</sys_id>',
        '<sys_mod_count>0</sys_mod_count>',
        '<sys_updated_by>admin</sys_updated_by>',
        '<sys_updated_on>' + now + '</sys_updated_on>',
        '<update_set/>',
        '<update_source/>',
        '<updated>' + items.length + '</updated>',
        '</sys_remote_update_set>'
    ].join('\n');

    const document = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<unload unload_date="' + now + '">',
        remoteUpdateSet,
        ...items.map((item) => updateXmlEntry(item, updateSetSysId, updateSetName, now)),
        '</unload>',
        ''
    ].join('\n');

    fs.mkdirSync(DIST, { recursive: true });
    const out = path.join(DIST, 'plugin-updater-v' + pkg.version + '-update-set.xml');
    fs.writeFileSync(out, document, 'utf8');

    console.log('Built ' + path.relative(ROOT, out));
    console.log('  ' + updateSetName + ' (' + items.length + ' records)');
    for (const item of items) {
        console.log('  - ' + TABLE_LABELS[item.table] + ': ' + item.targetName);
    }
}

try {
    build();
} catch (error) {
    console.error('Build failed: ' + error.message);
    process.exit(1);
}
