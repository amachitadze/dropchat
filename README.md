# drop

Minimal browser-based transfer of text, files and images between devices on one network. Open the page, scan the QR code, send. No accounts, no cloud, nothing leaves your network.

drop is self-hosted: **each person runs it on their own computer** (Windows, macOS or Linux). Other devices (phones, other PCs) on the same Wi-Fi just open the page in a browser.

## Run it on your computer

**Windows, one line** in PowerShell: installs Node.js if needed, the app, and a Start menu + desktop icon, then starts it.

```powershell
irm https://raw.githubusercontent.com/amachitadze/dropchat/main/install.ps1 | iex
```

**Manually** (any system):

1. Install [Node.js](https://nodejs.org) 18 or newer (the LTS version is fine).
2. Get the code and start it:

```
git clone https://github.com/amachitadze/dropchat.git
cd dropchat
npm install
npm start
```

3. Open `http://localhost:3000` on that computer. The console also prints the LAN address; the QR code in the app points to it. Scan it with a phone on the same Wi-Fi.

No git? Use **Code → Download ZIP** on GitHub, unzip, then run `npm install` and `npm start` in that folder.

**Windows firewall:** the first start asks whether Node.js may accept connections. Allow it on *private* networks, otherwise phones cannot reach it.

**Other port:** `PORT=4000 npm start` (macOS/Linux) or `$env:PORT=4000; npm start` (PowerShell).

## Phone install, notifications, offline shell (HTTPS)

Browsers enable these only on secure addresses. On `http://192.168.x.x` they are off; sending and receiving works anyway.

```
npm run cert
```

needs [mkcert](https://github.com/FiloSottile/mkcert) (`winget install FiloSottile.mkcert`). It creates a certificate for your own LAN addresses; the server switches to HTTPS automatically when `certs/cert.pem` and `certs/key.pem` exist. The script prints how to trust the root certificate on a phone. Never commit `certs/` (it is git-ignored).

## Web version (no install, no server)

**https://amachitadze.github.io/dropchat/** — open it on two devices on the same Wi-Fi, scan the QR codes (one each way) and send. Devices connect directly (WebRTC), nothing is stored anywhere, and there is no third-party server: it works only between devices on the same network. Phone-to-phone works; install it from the browser menu to get an app icon.

It is built from `p2p-version/` by `.github/workflows/pages.yml`. To publish your own copy: fork the repo, then **Settings → Pages → Source: GitHub Actions**.

## Run it online (own domain)

Live setup: landing page on Vercel (`drop.avma.ge`, never sleeps, sends a wake-up ping), chat and serverless version on Render (`app.drop.avma.ge/chat` online chat, `/secure` encrypted online chat, `/chatweb/` chat on one Wi-Fi, `/hub` all of them in one installable window). Full guide in Georgian: [GUIDE.md](GUIDE.md).

The same server can run on a host or VPS so people just open a link (HTTPS, installable, works across networks). Docker, Render blueprint and Caddy files are included; see [HOSTING.md](HOSTING.md) (Georgian). Public hosting adds limits: `MAX_TOTAL_MB`, `MAX_ROOMS`, `JOINS_PER_MIN`, `TRUST_PROXY`.

## Desktop app: three modes

The installed program (its first card offers the choice between the online chat and the encrypted online chat) opens as its own window with three cards: **Online chat** (online rooms, needs internet), **Chat on one Wi-Fi** (browser-to-browser, phones too) and **Encrypted chat between computers** (finds other computers running drop, TLS with pinned certificates, files up to 2 GB, nothing leaves the network). Details and security notes: [GUIDE.md](GUIDE.md).

## Features

- Several independent rooms at once, each with its own code.
- Files live only in the host computer's temp folder; a room is wiped 10 minutes after its last device leaves, and everything is cleared when the server starts.
- Optional: keep copies in the browser, auto-save received files to a folder (Chrome/Edge), sound and system notifications.
- A settings page explains privacy and security.

## Phone app (PWA)
`/hub` is one window with four cards (walkie-talkie, online chat, encrypted online chat, chat on one Wi-Fi). Install it from the browser menu (Android: "Install app", iPhone: Share, Add to Home Screen). The encrypted nearby-computers mode needs the desktop program and is only mentioned there.

## Walkie-talkie (`/radio`)
Push-to-talk groups (up to 10 devices at once), joined by QR code or link. Voice is encrypted on the device with a key derived from the group code; the server only relays it and writes nothing. The Android app ([APK](https://github.com/amachitadze/dropchat/releases/download/android/drop.apk)) also plays voice when it is in the background or the phone is locked; the web version needs to be open. A listener who does not have the app open, or is in quiet mode, keeps the latest recording from each member on their own device until it is heard (24 hours at most), and the speaker sees who is listening, who is not, and who is offline.

## End-to-end encrypted rooms
`/chat` is the online chat (no encryption, files up to 200 MB (300 MB per room in total), kept 24 hours after the last device leaves so you can come back). `/secure` is the encrypted online chat (files up to 50 MB). New rooms in `/secure` are encrypted in the browser (AES-256-GCM). The invite is `/secure#code.secret`: the secret sits after `#`, so it is never sent to the server, and the QR code is drawn in the browser. The server relays and briefly stores only ciphertext (file names, types and sizes are sealed too). The encrypted chat is deliberately one-shot: nothing is kept on the server (the room is forgotten 10 minutes after the last device leaves) or on the devices (the key lives in the tab only). The open chat is the one you can return to: its rooms (with files) are kept for 24 hours after the last device leaves (`EMPTY_MIN`) unless the owner deletes or closes them; a server restart wipes them. The server still sees metadata of encrypted rooms (room code, IP, sizes, timing). Short legacy codes still work and are unencrypted.

## Configuration (environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | 3000 | listening port |
| `MAX_MB` | 2048 | largest single file |
| `TTL_MIN` | 0 | expire items after N minutes (0 = keep for the session) |
| `MAX_ROOM_MB` | 300 | total size of files in one open-chat room |
| `EMPTY_MIN` | 10 (1440 in Docker) | keep an open-chat room N minutes after the last device leaves (encrypted rooms are always 10) |

## Security notes

Traffic is plain http/ws unless you use HTTPS (above). The room code works like a password: anyone on the network who knows it can read the room. Use it on networks you trust.

## Two versions

The server version (this page) needs one computer running Node, but pairs with a single scan and supports rooms and a storage view. The web version needs nothing installed, but pairing takes two scans and it has fewer features.

## License

[MIT](LICENSE)
