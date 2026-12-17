// npm run cert: makes a local HTTPS certificate that your own devices can trust.
// Needs `mkcert` (https://github.com/FiloSottile/mkcert). It creates a private root certificate on THIS computer
// and signs a certificate for localhost + this computer's LAN addresses. Nothing leaves your machine.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'certs');
const run = (args, opts = {}) => spawnSync('mkcert', args, { encoding: 'utf8', shell: process.platform === 'win32', ...opts });

if (run(['-help']).error || run(['-CAROOT']).status !== 0) {
  console.log(`
mkcert is not installed. Install it once, then run "npm run cert" again:

  Windows : winget install FiloSottile.mkcert
  macOS   : brew install mkcert
  Linux   : https://github.com/FiloSottile/mkcert#installation
`);
  process.exit(1);
}

const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
const names = ['localhost', '127.0.0.1', '::1', ...ips, `${os.hostname()}.local`];

console.log('1/3  Trusting the local root certificate on this computer (a system prompt may appear)…');
if (run(['-install'], { stdio: 'inherit' }).status !== 0) { console.error('mkcert -install failed'); process.exit(1); }

console.log('2/3  Making the certificate for:', names.join(', '));
fs.mkdirSync(out, { recursive: true });
const r = run(['-cert-file', path.join(out, 'cert.pem'), '-key-file', path.join(out, 'key.pem'), ...names], { stdio: 'inherit' });
if (r.status !== 0) { console.error('mkcert failed'); process.exit(1); }

// Only the PUBLIC root certificate is copied (never rootCA-key.pem), so it can be sent to a phone.
const caDir = run(['-CAROOT']).stdout.trim();
fs.copyFileSync(path.join(caDir, 'rootCA.pem'), path.join(out, 'drop-root-ca.pem'));

console.log(`
3/3  Done. Restart the server (npm start): it now serves https://${ips[0] || 'localhost'}:3000

Phones must trust the root certificate once, otherwise they will show a warning and refuse to install the app:
  File to send : certs/drop-root-ca.pem  (public certificate, safe to share; send it with drop itself)
  Android      : Settings → Security → Encryption & credentials → Install a certificate → CA certificate
  iPhone/iPad  : open the file → Install profile, then Settings → General → About → Certificate Trust Settings → enable it

Keep certs/key.pem and the mkcert folder (${caDir}) private. They are in .gitignore.
`);
