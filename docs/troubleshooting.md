# Troubleshooting

## Reading and sending the logs

**Help ▸ Show Logs** (⌥⌘L on macOS, Ctrl+Alt+L on Windows and Linux) or **View Logs** in the
Buzzers popover opens the Logs window. It shows this launch's lines live, Info and above; pick
**Debug** under Minimum Level to see every tap, menu command and state change. The Run picker
opens an earlier launch, and the Team picker and search narrow the list to one phone.

Each launch writes one file, `openpardy-<launch time>.jsonl`, to the `Logs` folder in the
app's data folder:

- macOS: `~/Library/Application Support/Openpardy/Logs`
- Windows: `%APPDATA%\Openpardy\Logs`
- Linux: `~/.config/Openpardy/Logs`

A file stops at 5 MB, and the app keeps the last 10 launches (20 MB at most). **Export Logs…**
in the Logs window saves a `.zip` with a readable `.log` and the raw `.jsonl` for every kept
launch, plus `system-info.txt` (app and OS version, buzzer port, local IP addresses). The
export contains team names, local IP addresses and phone browser info, never clue or answer
text, the Game PIN or the host token. Nothing is uploaded: send the zip yourself if you want
help.

## A phone can't open the buzzer page

The phone opens `http://<computer's IP>:<port>` (default port **8472**). The page and the
game both come from the computer running Openpardy, so the phone has to reach it directly over
the local network.

First check the logs. When a phone loads the page, the app logs
`Page requested by <IP> (<browser>)` in the Buzzer category. If that line appears, the request
reached the app and the problem is in the page or the game. If nothing is logged, the
connection never arrived: check the firewall, the network and the phone, in that order.

### Windows: Defender Firewall

The first time the buzzer server starts, Windows asks whether Openpardy may communicate on
networks.

- Tick **Private networks** and choose **Allow access**.
- If the network is set to **Public**, Windows blocks incoming connections even when the app
  is allowed on Private networks. Set the Wi-Fi network to **Private** (Settings › Network &
  internet › Wi-Fi › your network › Network profile type), or allow Openpardy on Public
  networks too.
- If you clicked **Cancel** or the prompt never showed, open **Windows Security › Firewall &
  network protection › Allow an app through firewall**, choose **Change settings**, find
  Openpardy (or add it with **Allow another app…**) and tick **Private**.

### Linux: ufw or firewalld

Most desktop distributions block incoming connections when a firewall is on. Open the buzzer
port (replace 8472 if you changed it in Settings):

```sh
# Ubuntu, Mint and others with ufw
sudo ufw allow 8472/tcp

# Fedora, openSUSE and others with firewalld
sudo firewall-cmd --add-port=8472/tcp            # until reboot
sudo firewall-cmd --permanent --add-port=8472/tcp && sudo firewall-cmd --reload
```

### macOS: firewall

If the macOS firewall is on (System Settings › Network › Firewall), macOS asks whether
Openpardy may accept incoming connections the first time the server starts. Choose **Allow**.
If you denied it, open **Options…** in the Firewall settings and set Openpardy to **Allow
incoming connections**.

### The network

- **Same Wi-Fi?** Phones must be on the same network as the computer. Mobile data won't work.
- **Guest Wi-Fi and client isolation.** Guest networks, hotel, school and office Wi-Fi often
  stop devices from reaching each other ("AP isolation", "client isolation"). Use your own
  network, a phone hotspot that the computer joins too, or a travel router.
- **VPN or wrong address.** The join link uses one of the computer's local IPv4 addresses (see
  [how it's chosen](buzzer-protocol.md#which-address-the-join-link-uses)). A VPN, a virtual
  machine adapter or both Ethernet and Wi-Fi can make it pick an address the phones can't
  reach. Turn the VPN off, then leave the game and resume it so the server restarts with the
  right address. The `Network: …` line at the start of the log shows which addresses the
  computer had.
- **Port in use.** If another program uses the port, the Buzzers button turns red and the
  error names the port. Close the other program, then choose **Restart Buzzers**. (Changing
  the port needs the Buzzers settings pane, which arrives with the self-hosted server
  support.)

### Android: `ERR_TOO_MANY_RETRIES` in Chrome

Recent Chrome versions on Android need the **Nearby devices** (local network) permission to
reach a device on the Wi-Fi. Without it the page fails with `ERR_TOO_MANY_RETRIES` and the
computer sees no connection at all. On the phone, open **Settings › Apps › Chrome ›
Permissions**, allow **Nearby devices**, then close and reopen Chrome. Samsung Internet and
Firefox usually work without this.

## Phones keep dropping

Each drop is logged in the Buzzer category as one line:

```
Disconnected Owls (192.168.1.37 #a1b2) (connected 12m 4s): no pong for 60s (heartbeat timeout; phone locked, in the background, or off Wi-Fi). Phones still joined: 3
```

That is the team, the phone's IP and a short connection id, how long it had been connected,
and the reason. Common reasons:

| Reason | What it usually means |
|---|---|
| phone closed the connection (…) | The page was closed or reloaded, or the browser closed it in the background. |
| the connection ended without a WebSocket close | Wi-Fi dropped or the phone slept. |
| no pong for 60s (heartbeat timeout; …) | The phone stopped answering pings: screen locked, browser frozen in the background. |
| network error: … | The operating system reported a network failure for that connection. |
| the same phone reconnected and took its team back | Not a problem: the phone came back before the old connection timed out. |
| removed by the host | You removed the phone from the Buzzers popover. |

When the phone comes back, it sends a report of the last drop, logged as
`Phone report (<IP> #id): …` with how long the page was hidden. Phones that were in the
background at the time are the usual cause; keep the screen on during the game.

The team keeps its score and its claim while its phone is away; the Control and Display flag
it as disconnected. The phone rejoins its team by itself when it reconnects. Logs never contain
clue text, answers, Final answers or the Game PIN.

## "Reconnecting to the buzzer server…" (self-hosted)

Openpardy shows this when it lost its connection to your self-hosted server. The server keeps
the room for its grace period (30–60 s); if Openpardy gets back in time, play continues with
the same PIN and phones. After that the room is closed and **Restart Buzzers** opens a new one.
See [self-hosting.md](self-hosting.md#when-the-connection-drops) for the error messages.
