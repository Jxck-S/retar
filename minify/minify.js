#!/usr/bin/env node
// Minifies the scripts, libraries, style.css and index.html of an installed copy of html/ in place,
// and gives the global names of the scripts random replacements.
// Usage: node minify.js <html folder>      (install.sh runs this when MINIFY_JS=yes)
//
// All scripts on the page share one global scope, so a global has to get the same new name in
// every file. A global keeps its name if something else might refer to it: everything in
// defaults.js (config.js sets those), whatever config.js, banner.html or the HTML mention, and
// names that are also used as a property or in a string. Properties and strings never change.
//
// Scripts that aren't in cachebust.list are left alone, and so are all names they mention: browsers
// can hold on to an old copy of those, which has to keep working with the new scripts.
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const acorn = require('acorn');
const CleanCSS = require('clean-css');
const { minify } = require('terser');

const WORD = /[A-Za-z_$][\w$]*/g;

const folder = process.argv[2];
if (!folder || !fs.existsSync(path.join(folder, 'index.html'))) {
    console.error('usage: node minify.js <html folder>');
    process.exit(1);
}
const read = (name) => fs.readFileSync(path.join(folder, name), 'utf8');
const readIfPresent = (name) => (fs.existsSync(path.join(folder, name)) ? read(name) : '');
const parse = (code, options) => acorn.parse(code, { ecmaVersion: 'latest', ...options });

function boundNames(pattern) {
    if (!pattern) return [];
    switch (pattern.type) {
        case 'Identifier': return [pattern.name];
        case 'ObjectPattern': return pattern.properties.flatMap((p) => boundNames(p.value || p.argument));
        case 'ArrayPattern': return pattern.elements.flatMap(boundNames);
        case 'AssignmentPattern': return boundNames(pattern.left);
        case 'RestElement': return boundNames(pattern.argument);
        default: throw new Error(`unexpected ${pattern.type}`);
    }
}

function walk(node, visit) {
    if (Array.isArray(node)) {
        node.forEach((child) => walk(child, visit));
    } else if (node && typeof node.type === 'string') {
        visit(node);
        for (const key of Object.keys(node)) {
            if (node[key] && typeof node[key] === 'object') walk(node[key], visit);
        }
    }
}

// Top level let, const, class and function, plus var wherever it isn't inside a function
function globalNames(ast) {
    const names = [];
    const visit = (node, top) => {
        if (Array.isArray(node)) return node.forEach((child) => visit(child, top));
        if (!node || typeof node.type !== 'string') return undefined;
        if (/Function|Class/.test(node.type)) {
            if (top && node.type.endsWith('Declaration')) names.push(node.id.name);
            return undefined;
        }
        if (node.type === 'VariableDeclaration' && (top || node.kind === 'var')) {
            names.push(...node.declarations.flatMap((d) => boundNames(d.id)));
        }
        return Object.values(node).forEach((child) => {
            if (child && typeof child === 'object') visit(child, false);
        });
    };
    visit(ast.body, true);
    return names;
}

// Every word used as a property or inside a string. Such a name might be one of the globals:
// scripts reach them through window (also as "global" or "root") and in generated onclick="..." code.
function possibleReferences(ast) {
    const words = [];
    walk(ast, (node) => {
        const text = node.type === 'Literal' ? node.value : node.type === 'TemplateElement' ? node.value.raw : null;
        if (typeof text === 'string') words.push(...(text.match(WORD) || []));
        if (node.type === 'MemberExpression' && !node.computed) words.push(node.property.name);
        if (node.type === 'CallExpression' && node.callee.name === 'eval') {
            throw new Error(`eval() at offset ${node.start}`);
        }
    });
    return words;
}

// Inline scripts and onclick="..." style attributes
function codeInHtml(html) {
    return [
        ...[...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((match) => match[1]),
        ...[...html.matchAll(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi)].map((match) => match[1]),
    ];
}

function withoutComments(html) {
    const [start, ...rest] = html.split('<!--');
    return start + rest.map((part) => {
        const end = part.indexOf('-->');
        if (end < 0) throw new Error('index.html: comment is not closed');
        return part.slice(end + 3);
    }).join('');
}

function randomName(taken) {
    for (;;) {
        const name = `_${crypto.randomBytes(4).toString('hex')}`;
        if (!taken.has(name)) {
            taken.add(name);
            return name;
        }
    }
}

async function main() {
    const files = fs.readdirSync(folder).filter((name) => name.endsWith('.js') && name !== 'config.js');
    const cacheBusted = new Set(fs.readFileSync(path.join(__dirname, '../cachebust.list'), 'utf8').split('\n'));
    const scripts = files.map((name) => {
        const code = read(name);
        return { name, code, ast: parse(code) };
    });
    const page = scripts.filter(({ name }) => cacheBusted.has(name));
    const untouched = scripts.filter(({ name }) => !cacheBusted.has(name));

    const taken = new Set(scripts.flatMap(({ code }) => code.match(WORD) || []));
    const keep = new Set([
        ...page.filter(({ name }) => name === 'defaults.js').flatMap(({ ast }) => globalNames(ast)),
        ...page.flatMap(({ ast }) => possibleReferences(ast)),
        ...untouched.flatMap(({ code }) => code.match(WORD) || []),
        ...['config.js', 'banner.html'].flatMap((name) => readIfPresent(name).match(WORD) || []),
        ...codeInHtml(read('index.html')).flatMap((code) => code.match(WORD) || []),
        ...(process.env.MINIFY_KEEP || '').split(/[\s,]+/),
    ]);
    const renamed = new Map();
    const kept = new Set();
    for (const name of page.flatMap(({ ast }) => globalNames(ast))) {
        if (keep.has(name)) kept.add(name);
        else if (!renamed.has(name)) renamed.set(name, randomName(taken));
    }

    // Kept names are listed too. Reserving them would also keep local variables with the same name.
    const names = [...renamed, ...[...kept].map((name) => [name, name])];

    const results = [];
    for (const { name, code } of page) {
        const props = Object.fromEntries(names.map(([from, to]) => [`$${from}`, to]));
        const { code: output } = await minify({ [name]: code }, {
            compress: true,
            mangle: { toplevel: true },
            nameCache: { vars: { props } },
            format: { comments: false },
        });

        const ast = parse(output);
        const expected = globalNames(parse(code)).map((global) => renamed.get(global) || global);
        const found = new Set(globalNames(ast));
        const lost = expected.filter((global) => !found.has(global));
        if (lost.length) throw new Error(`${name}: lost ${lost.slice(0, 5).join(', ')}`);
        results.push([name, output]);
    }

    const scriptCount = results.length;

    for (const file of fs.readdirSync(path.join(folder, 'libs')).filter((name) => name.endsWith('.js'))) {
        const name = `libs/${file}`;
        const source = read(name);
        // Libraries have to keep their license notice: /*! comments, or // lines at the top
        const [notice] = source.match(/^(\/\/.*\n)+/) || [];
        const { code } = await minify({ [name]: source }, { format: { comments: /^!/, preamble: notice && notice.trim() } });
        results.push([name, code]);
    }

    const css = new CleanCSS({ level: 1, rebase: false, inline: false }).minify(read('style.css'));
    if (css.errors.length) throw new Error(`style.css: ${css.errors[0]}`);
    results.push(['style.css', css.styles]);

    // Line breaks have to stay: scripts that update the page after the install replace whole lines
    const html = withoutComments(read('index.html'));
    results.push(['index.html', `${html.split('\n').map((line) => line.trim()).filter(Boolean).join('\n')}\n`]);

    // Only written once every file worked
    const before = results.map(([name]) => read(name));
    for (const [name, output] of results) fs.writeFileSync(path.join(folder, name), output);
    const size = (list) => Math.round(list.reduce((sum, text) => sum + text.length, 0) / 1024);
    console.log(`Minified ${results.length} files, ${size(before)} kB to ${size(results.map(([, output]) => output))} kB, renamed ${renamed.size} of ${renamed.size + kept.size} globals in ${scriptCount} scripts`);
}

main().catch((error) => {
    console.error(`minify: ${error.message}`);
    process.exit(1);
});
