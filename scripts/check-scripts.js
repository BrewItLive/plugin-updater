#!/usr/bin/env node
'use strict';

/**
 * Parses the JavaScript held in the <script> fields of the record exports so a
 * syntax error is caught here rather than in an instance. This only checks that
 * the code parses; it does not run it, and it knows nothing about the
 * ServiceNow server API.
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');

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

let checked = 0;
let failed = 0;

for (const file of listSourceFiles(SRC)) {
    const raw = fs.readFileSync(file, 'utf8');
    const blocks = raw.match(/<script><!\[CDATA\[([\s\S]*?)\]\]><\/script>/g) || [];

    for (const block of blocks) {
        const code = block.replace(/^<script><!\[CDATA\[/, '').replace(/\]\]><\/script>$/, '');
        const relative = path.relative(ROOT, file);
        try {
            new vm.Script(code, { filename: relative });
            checked++;
            console.log('ok   ' + relative);
        } catch (error) {
            failed++;
            console.error('FAIL ' + relative + ': ' + error.message);
        }
    }
}

if (checked === 0 && failed === 0) {
    console.error('No <script> fields were found under src/, which is not what this repo should look like.');
    process.exit(1);
}

console.log(failed === 0
    ? checked + ' script field(s) parsed cleanly.'
    : failed + ' script field(s) failed to parse.');

process.exit(failed === 0 ? 0 : 1);
