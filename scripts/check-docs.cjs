const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

function headings(file) {
  return new Set([...fs.readFileSync(file, 'utf8').matchAll(/^#{1,6} (.+)$/gm)]
    .map(([, title]) => title.trim().toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replace(/ /g, '-')));
}

function missingLink(from, link) {
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(link)) return false;
  const [relative, fragment] = link.split('#', 2);
  const file = relative ? path.resolve(path.dirname(from), decodeURIComponent(relative)) : from;
  return !file.startsWith(root + path.sep) || !fs.existsSync(file) ||
    (Boolean(fragment) && file.endsWith('.md') && !headings(file).has(decodeURIComponent(fragment)));
}

if (require.main === module) {
  const files = ['README.md', 'AGENTS.md', 'knowledge-network/README.md', ...fs.readdirSync(path.join(root, 'docs'))
    .filter(name => name.endsWith('.md')).map(name => path.join('docs', name))];
  for (const name of files) {
    const file = path.join(root, name);
    for (const [, target] of fs.readFileSync(file, 'utf8').matchAll(/\]\(([^\s)]+)\)/g)) {
      if (missingLink(file, target)) {
        console.error(`${name}: broken local link ${target}`);
        process.exitCode = 1;
      }
    }
  }
  if (!process.exitCode) console.log(`Validated local links in ${files.length} Markdown files.`);
}

module.exports = { missingLink };
