// Pre-package check (development PC only) — the SAME file is in every module's deploy/ folder.
//
// Development and the office differ only in .env: on the development PC every database is local
// (PIMS + employee copies on 127.0.0.1, read-only user dev_pc2_reader), in the office PIMS lives on
// the PIMS server. Code must therefore never NAME a machine, a drive or a database — it reads them
// from .env. This check refuses a package when lines ADDED since the last package contain:
//   - an IP address (other than 127.0.0.1 / 0.0.0.0)
//   - a http://localhost or http://127.0.0.1 address
//   - a D:\ path (the office installs on E:\)
//   - a development database / user name: OFFICE_DB_DUMP…, eil_employees_<digits>, cmp_pims_<digits>,
//     dev_pc2_reader, and every *_NAME / *_USER value of this module's local .env
// Comment lines are ignored. A deliberate line is allowed with the marker  dev-name-ok  on it.
//
//   require('./dev-name-check')({ root, base })   → throws with the list, or returns a one-line summary
//   node deploy/dev-name-check.js [base]           → same, from the command line (base defaults to HEAD~1)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SKIP_FILE = /(^|\/)(package-lock\.json|[^/]*\.min\.js|[^/]*\.md|[^/]*\.map)$|(^|\/)(vendor|node_modules)\//i;
const COMMENT = /^\s*(\/\/|\/\*|\*|#|<!--|--|REM\b|::)/i;
const COMMON = new Set(['postgres', 'localhost', '127.0.0.1', 'true', 'false']);

function envNames(root) {
  const names = new Set();
  for (const f of ['backend/.env', '.env']) {
    const file = path.join(root, f);
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]*(NAME|_DB|_USER))\s*=\s*"?([^"#\s]+)"?/);
      if (m && m[3].length >= 4 && !COMMON.has(m[3].toLowerCase())) names.add(m[3]);
    }
  }
  return [...names];
}

function check({ root, base }) {
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  try { git('rev-parse', '--verify', `${base}^{commit}`); } catch { throw new Error(`dev-name-check: base ${base} is not a commit in ${root}`); }
  const names = envNames(root);
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rules = [
    ['IP address', /\b(?!127\.0\.0\.1\b)(?!0\.0\.0\.0\b)(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}\b(?!\.\d)/],
    ['localhost address', /https?:\/\/(localhost|127\.0\.0\.1)\b/i],
    ['D:\\ path', /\b[dD]:[\\/]{1,2}[A-Za-z_$]/],
    ['dev database name', /\bOFFICE_DB_DUMP\w*|\beil_employees_\d+|\bcmp_pims_\d+|\bdev_pc2_reader\b/i],
    ...(names.length ? [['name from local .env', new RegExp(`(^|[^\\w])(${names.map(esc).join('|')})(?![\\w])`)]] : []),
  ];

  const diff = git('diff', '-U0', '--no-color', '--no-ext-diff', `${base}..HEAD`);
  const hits = [];
  let file = null, line = 0;
  for (const l of diff.split('\n')) {
    if (l.startsWith('+++ ')) { file = l.slice(4).replace(/^b\//, ''); if (file === '/dev/null' || SKIP_FILE.test(file)) file = null; continue; }
    const h = l.match(/^@@ -\d+(?:,\d+)? \+(\d+)/);
    if (h) { line = Number(h[1]); continue; }
    if (!file || !l.startsWith('+') || l.startsWith('+++')) continue;
    const text = l.slice(1);
    if (!COMMENT.test(text) && !/dev-name-ok/.test(text)) {
      for (const [what, re] of rules) {
        const m = text.match(re);
        if (m) { hits.push(`  ${file}:${line}  ${what} "${(m[2] || m[0]).trim()}"  →  ${text.trim().slice(0, 110)}`); break; }
      }
    }
    line++;
  }
  if (hits.length) {
    throw new Error(`Development-PC names in new code (${hits.length}) — read them from .env instead, or mark a deliberate line with  dev-name-ok :\n${hits.join('\n')}`);
  }
  return `dev-name-check OK (lines added since ${base.slice(0, 7)}: no IPs, localhost addresses, D:\\ paths or dev database names)`;
}

module.exports = check;
if (require.main === module) {
  try { console.log(check({ root: path.join(__dirname, '..'), base: process.argv[2] || 'HEAD~1' })); }
  catch (e) { console.error(e.message); process.exit(1); }
}
