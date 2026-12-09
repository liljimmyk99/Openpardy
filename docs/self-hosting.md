# Self-hosting the buzzer server

Openpardy's phone buzzers normally run inside the app (the **built-in server**), for phones on
the same network as the computer. The **self-hosted server** is the same buzzer as a Docker
container you run somewhere reachable from the internet, so phones on other networks can join.

> **Phones on the same Wi-Fi as the computer? Use the built-in server.** It needs no setup and
> it's the default.

The server is [Macpardy-Buzzer-Server](https://github.com/liljimmyk99/Macpardy-Buzzer-Server),
shared with Macpardy. Its
[self-hosting guide](https://github.com/liljimmyk99/Macpardy-Buzzer-Server/blob/master/docs/self-hosting.md)
covers Docker and compose, a domain (DuckDNS) and port forwarding, the reverse proxy for HTTPS,
the host token, limits and the grace period. Openpardy speaks **host protocol v1**, which
server `0.1.0` and later speak.

## Connecting Openpardy

1. Open **Settings** (⌘, on macOS, Ctrl+, on Windows and Linux, or **Buzzer Settings…** in
   the Buzzers popover) and go to **Buzzers**.
2. Choose **External server (phones anywhere)**.
3. Enter the server address, `https://<your domain>`. A bare host name gets `https://`. Plain
   `http://` is only accepted for a server on the same computer (`localhost`, `127.0.0.1`),
   because the host token must never travel unencrypted.
4. Paste the **host token** (the server's `MACPARDY_HOST_TOKEN`) and choose **Save Token**.

The choice applies the next time a game starts. The Game PIN then comes from the server, and
the QR code and join link point at your address (`https://<your domain>?code=<PIN>`).

## The host token

- It is stored encrypted with the operating system's keystore: the Keychain on macOS, DPAPI on
  Windows, the Secret Service (GNOME Keyring) or KWallet on Linux. It is never written to
  `settings.json`, never logged, and never shown again after you save it. **Remove Saved
  Token** deletes it.
- On Linux without a keyring, Openpardy can't encrypt the token and won't save it; Settings
  says so. Install and unlock GNOME Keyring or KWallet, then restart Openpardy.
- It is only sent over `wss://` (or `ws://` to a server on the same computer).

## When the connection drops

If the computer loses its connection to the server mid-game, Openpardy shows **Reconnecting to
the buzzer server…**. The server keeps the room for its grace period
(30–60 s, 45 s by default). Openpardy retries every 1–5 s and, if it gets back in time, takes
the room back with the same Game PIN and phones and resyncs the game. After the grace period
the room is gone: the Buzzers button turns red and **Restart Buzzers** opens a new room with a
new PIN.

Error messages and what they mean:

| Message | Cause |
|---|---|
| Set the external server's address and host token in Settings > Buzzers. | No usable address, or no saved token |
| The buzzer server didn't accept the host token. | The token doesn't match the server's `MACPARDY_HOST_TOKEN` |
| Too many wrong tokens were sent to the buzzer server. | The server locks an address out for 5 minutes after 5 wrong tokens in a minute |
| This version of Openpardy and the buzzer server can't work together. | Host protocol versions don't overlap; update one of them |
| The buzzer server is full. | The server already runs its maximum number of rooms |
| Couldn't reach the buzzer server: … | Wrong address, server down, DNS, TLS or proxy problem; the reason follows |

The wire format is in [buzzer-protocol.md](buzzer-protocol.md#self-hosted-server).
