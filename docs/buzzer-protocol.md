# Buzzer protocol

Phones talk to Openpardy with the same **phone protocol v10** as Macpardy and
Macpardy-Buzzer-Server. The message reference (every `type`, its fields, reject reasons and
the phone's disconnect report) is Macpardy's
[`buzzer-protocol.md`](https://github.com/liljimmyk99/Macpardy/blob/master/docs/buzzer-protocol.md).
This page lists only what is specific to Openpardy.

## The built-in server

When a game is selected and **phone buzzers** are on, the app listens on all interfaces at the
port from Settings (default **8472**, 1024–65535) and serves:

| Path | Answer |
|---|---|
| `GET /`, `GET /index.html` (and `HEAD`) | `buzzer.html` |
| `GET /ws` with `Upgrade: websocket` | the phone WebSocket |
| any other path | `404` |
| any other method | the connection is closed |

Nothing else is served: no other files, no API. Request headers are capped at 16 KB and a
WebSocket message from a phone at 64 KB (a larger one closes the socket with code 1009, logged
as an oversized message).

The join link is `http://<local IPv4>:<port>` and the QR code encodes
`http://<local IPv4>:<port>?code=<PIN>`, which joins without typing the PIN. A new 6-character
Game PIN is drawn every time the server starts: a new game, a resumed game, a restart after an
error, or buzzers turned back on.

The app keeps the computer from suspending and its windows from throttling timers while the
server runs, so phones keep getting answers when the app is in the background.

## The page

`resources/buzzer/buzzer.html` is copied unchanged from Macpardy-Buzzer-Server at the tag in
`resources/buzzer/VERSION`, which also records the file's SHA-256 (a unit test checks it).
Update it only with the sync script, from a local checkout of the server:

```sh
pnpm sync:buzzer ../Macpardy-Buzzer-Server 0.1.0
```

Changes to the page go to Macpardy-Buzzer-Server first. The page still says "Macpardy!" in its
title and keeps the `macpardy.deviceId` / `macpardy.lastDisconnect` storage keys: those are
contract values shared with Macpardy.

## Which address the join link uses

Macpardy prefers `en*` interfaces on macOS. Openpardy runs on Windows and Linux too, so the
rule (`src/core/buzzer/preferredAddress.ts`) is:

1. Only IPv4, never loopback or link-local (`169.254.x.x`).
2. Skip virtual and tunnel adapters: `utun`, `bridge`, `awdl`, `llw`, `ap`, `gif`, `stf`
   (macOS); `docker`, `br-`, `veth`, `virbr`, `tun`, `tap`, `wg`, `tailscale`, `zt` (Linux);
   `vEthernet`, `VMware`, `VirtualBox`, `ZeroTier`, `Tailscale` (Windows) and the like.
3. Prefer a named Wi-Fi or Ethernet adapter (`en*`, `eth*`, `wl*`, `Wi-Fi`, `Ethernet`) with
   a private (RFC 1918) address, then any named adapter, then any private address, then
   anything left.

The app checks the network every 5 seconds and logs `Network: …` at start and
`Network changed: A → B` when it changes. A running server keeps the join link it started
with; to get a link with the new address, start the buzzers again (leave the game and resume
it), as in Macpardy.

## Differences from Macpardy

- WebSocket framing is done by the [`ws`](https://github.com/websockets/ws) package instead of
  a hand-written frame parser; close codes and limits are the same.
- The network is polled every 5 s instead of watched with `NWPathMonitor`.
- The address rule above covers Windows and Linux adapter names.

## Self-hosted server

With **External server** chosen in Settings, the app runs no server of its own. It connects
out to `wss://<entered address>/host` (`ws://` only for a server on the same computer) and
speaks **host protocol v1** with
[Macpardy-Buzzer-Server](https://github.com/liljimmyk99/Macpardy-Buzzer-Server), whose
`BuzzerHostProtocol` module and Macpardy's
[buzzer-protocol.md](https://github.com/liljimmyk99/Macpardy/blob/master/docs/buzzer-protocol.md#self-hosted-server)
define the messages. Phones talk to that server exactly as they would to the built-in one.

The port is `src/core/buzzerHost` (messages, constants) and `src/main/buzzer/RemoteBackend.ts`:

- `hello` carries the host token, `version: 1`, `client: "Openpardy/<version>"` and, when
  reconnecting, the resume token from `roomOpened`. Neither token is ever logged.
- The app waits 10 s for `roomOpened`, answers every `ping` with `pong`, and treats 20 s
  without any message as a dropped connection.
- After a drop it retries with `hello` + resume token, waiting 1 s, then doubling to at most
  5 s, until the room's grace period (30–60 s) runs out. A `roomOpened` with `resumed: false`
  or a `roomNotFound` error ends the room at once.
- Game changes are the same commands the built-in room takes (`updateTeams`, `updateScores`,
  `setBuzzerMode`, …). Commands sent while disconnected are dropped; the app replays the whole
  game state after taking the room back.
- Host messages are capped at 1 MiB, as on the server.

Setup and the host token: [self-hosting.md](self-hosting.md).

Troubleshooting phones that can't connect or keep dropping:
[troubleshooting.md](troubleshooting.md).
