const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { missingLink } = require('../scripts/check-docs.cjs');

const root = path.resolve(__dirname, '..');
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const sectionPattern = /^docs\/[A-Za-z0-9][A-Za-z0-9_-]*\.md#[\p{L}\p{N}_-]+$/u;
const colorPattern = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const errors = [];
const fail = (at, message) => errors.push(`${at}: ${message}`);
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const textKey = value => value.trim().normalize('NFC').toLowerCase();

function text(value, at) {
  if (typeof value === 'string' && /[\p{L}\p{N}]/u.test(value)) return true;
  fail(at, 'expected meaningful, nonempty text');
  return false;
}

function slug(value, at) {
  if (typeof value === 'string' && idPattern.test(value)) return true;
  fail(at, 'expected a lowercase kebab-case ID');
  return false;
}

function rows(graph, key) {
  const value = graph[key];
  if (!Array.isArray(value) || value.length === 0) {
    fail(key, 'expected a nonempty array');
    return [];
  }
  return value;
}

function indexedRows(graph, key, check) {
  const ids = new Set();
  const labels = new Set();
  for (const [index, entry] of rows(graph, key).entries()) {
    const at = `${key}[${index}]`;
    if (!isRecord(entry)) {
      fail(at, 'expected an object');
      continue;
    }
    if (slug(entry.id, `${at}.id`)) {
      if (ids.has(entry.id)) fail(`${at}.id`, `duplicate ID ${entry.id}`);
      ids.add(entry.id);
    }
    if (text(entry.label, `${at}.label`)) {
      const label = textKey(entry.label);
      if (labels.has(label)) fail(`${at}.label`, `duplicate label ${JSON.stringify(entry.label)}`);
      labels.add(label);
    }
    check?.(entry, at);
  }
  return ids;
}

function expectedSections() {
  const docs = path.join(root, 'docs');
  const sections = new Set();
  for (const file of fs.readdirSync(docs, { withFileTypes: true })) {
    if (!file.isFile() || !file.name.endsWith('.md')) continue;
    const markdown = fs.readFileSync(path.join(docs, file.name), 'utf8');
    for (const [, title] of markdown.matchAll(/^## (.+)$/gm)) {
      // Match the anchor normalization in scripts/check-docs.cjs.
      const anchor = title.trim().toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replace(/ /g, '-');
      const section = `docs/${file.name}#${anchor}`;
      if (!sectionPattern.test(section)) fail(section, 'heading does not produce a safe section link');
      if (sections.has(section)) fail(section, 'multiple level-two headings share this anchor');
      sections.add(section);
    }
  }
  return sections;
}

function validate(graph, expected) {
  const groups = indexedRows(graph, 'groups', (entry, at) => {
    if (typeof entry.color !== 'string' || !colorPattern.test(entry.color)) {
      fail(`${at}.color`, 'expected a hexadecimal CSS color');
    }
  });
  const types = indexedRows(graph, 'types');
  const covered = new Set();
  const nodes = indexedRows(graph, 'nodes', (entry, at) => {
    if (!groups.has(entry.group)) fail(`${at}.group`, 'expected a declared group ID');
    text(entry.description, `${at}.description`);
    if (!Array.isArray(entry.aliases) || entry.aliases.length === 0) {
      fail(`${at}.aliases`, 'expected a nonempty array of aliases');
    } else {
      const aliases = new Set();
      for (const [index, alias] of entry.aliases.entries()) {
        const aliasAt = `${at}.aliases[${index}]`;
        if (!text(alias, aliasAt)) continue;
        const key = textKey(alias);
        if (aliases.has(key)) fail(aliasAt, `duplicate alias ${JSON.stringify(alias)}`);
        aliases.add(key);
      }
    }

    const { section } = entry;
    if (typeof section !== 'string' || !sectionPattern.test(section)) {
      fail(`${at}.section`, 'expected a safe docs/<file>.md#<heading> link');
      return;
    }
    if (missingLink(path.join(root, 'README.md'), section)) {
      fail(`${at}.section`, `broken local link ${section}`);
    } else if (!expected.has(section)) {
      fail(`${at}.section`, `must target a level-two heading: ${section}`);
    }
    if (covered.has(section)) fail(`${at}.section`, `duplicate section ${section}`);
    covered.add(section);
  });
  for (const section of expected) {
    if (!covered.has(section)) fail('nodes', `no node for ${section}`);
  }

  const neighbors = new Map([...nodes].map(id => [id, new Set()]));
  const seenEdges = new Set();
  const edges = rows(graph, 'edges');
  for (const [index, edge] of edges.entries()) {
    const at = `edges[${index}]`;
    if (!isRecord(edge)) {
      fail(at, 'expected an object');
      continue;
    }
    const { source, target, type, note } = edge;
    text(note, `${at}.note`);
    if (!nodes.has(source)) fail(`${at}.source`, 'expected a declared node ID');
    if (!nodes.has(target)) fail(`${at}.target`, 'expected a declared node ID');
    if (!types.has(type)) fail(`${at}.type`, 'expected a declared type ID');
    if (!nodes.has(source) || !nodes.has(target) || !types.has(type)) continue;
    if (source === target) {
      fail(at, `self-loop on ${source}`);
      continue;
    }
    const key = `${source}/${target}/${type}`;
    if (seenEdges.has(key)) fail(at, `duplicate edge ${source} → ${target} (${type})`);
    seenEdges.add(key);
    neighbors.get(source).add(target);
    neighbors.get(target).add(source);
  }

  // Ensure every topic is reachable when edge direction is ignored.
  if (nodes.size) {
    const first = nodes.values().next().value;
    const reachable = new Set([first]);
    for (const current of reachable) {
      for (const next of neighbors.get(current)) reachable.add(next);
    }
    const disconnected = [...nodes].filter(id => !reachable.has(id));
    if (disconnected.length) fail('edges', `not connected to ${first}: ${disconnected.join(', ')}`);
  }
  return { nodes: nodes.size, edges: edges.length };
}

try {
  const filename = path.join(__dirname, 'graph-data.js');
  const globals = {};
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), globals, { filename, timeout: 1000 });
  if (!isRecord(globals.RL_GRAPH)) {
    fail('graph-data.js', 'expected globalThis.RL_GRAPH to be an object');
  } else {
    const sections = expectedSections();
    const counts = validate(globals.RL_GRAPH, sections);
    if (!errors.length) {
      console.log(`Validated ${counts.nodes} topics and ${counts.edges} edges across ${sections.size} catalog sections.`);
    }
  }
} catch (error) {
  fail('knowledge network', error.message);
}

if (errors.length) {
  for (const error of errors) console.error(error);
  process.exitCode = 1;
}
