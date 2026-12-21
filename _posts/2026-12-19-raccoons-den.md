---
layout: post
title: "Raccoon's Den - Building a Peer-to-Peer C2 Without a Team Server"
---

<img width="200" align="left" src="/images/raccoons-den/racc_logo.png" alt="Raccoon's Den logo"> I can see three machines. My colleague can see two. Same Red Team exercise, same room, two browser refreshes each. The really annoying bit? Both maps might be right. That's one of the more interesting problems I got myself into when I started building [Raccoon's Den](https://github.com/BenjiTrapp/RaccoonsDen), a peer-to-peer command and control (C2) framework written in Go and Rust.

About ten months ago I asked myself how much of a team server I could get rid of. Somewhere along the way I ended up writing a collaborative LaTeX editor. I'll leave it up to you to decide at which point the German overengineering kicked in.

<br clear="all">

The machines, people and times in the walkthrough are fictional. I'm using one export job to follow a question from the browser down to the operating system and back into the report. If you're here for the kernel side, [start with the last 4 KiB of the file](#linux-and-io_uring).

> Raccoon's Den is for authorized adversary simulation. Use it in your own lab or with written permission and agreed rules of engagement.

Started as a joke, this AI-Slop video still kind of fits. If you ignore the casual AI-Slop including music it still provides a quick overview about the tool:
<video controls playsinline preload="none" width="100%" poster="/images/raccoons-den/purple-team-c2-poster.jpg" aria-label="Purple Team C2 Framework">
  <source src="/images/raccoons-den/purple-team-c2.mp4" type="video/mp4">
  <track kind="captions" src="/images/raccoons-den/purple-team-c2.vtt" srclang="en" label="English">
</video>

*[Purple Team C2 Framework](/images/raccoons-den/purple-team-c2.mp4) · 1:36 · At 1:06 the two teams compare the operator log with the ATT&CK matrix.*

- [Where Did the Team Server Go?](#where-did-the-team-server-go)
- [The German Part of the Go and Rust Story](#the-german-part-of-the-go-and-rust-story)
- [Two Operators, Two Maps](#two-operators-two-maps)
  - [How accurate are eight seconds?](#how-accurate-are-those-eight-seconds)
- [What the Team Actually Shares](#what-the-team-actually-shares)
  - [SQLite snapshot experiment](#sqlite-snapshot-experiment)
- [From Threat Intel to a Finding](#from-threat-intel-to-a-finding)
- [AD Breaker and the Temporary Group](#ad-breaker-and-the-temporary-group)
- [Initial Access Before the First Check-in](#initial-access-before-the-first-check-in)
  - [What the workspace covers](#what-the-initial-access-workspace-covers)
  - [ExcelCoon and the missing workbook](#excelcoon-and-the-missing-workbook)
  - [Joining the evidence in Defender XDR](#joining-the-evidence-in-defender-xdr)
  - [What counts as initial access?](#what-counts-as-initial-access)
- [Pretext, Login Clone, BitB and ClickFix](#pretext-login-clone-bitb-and-clickfix)
- [Three Microsoft Teams Scenarios](#three-microsoft-teams-scenarios)
  - [Teams Phishing and the Message From IT](#teams-phishing-and-the-message-from-it)
  - [The Custom Teams C2 Channel](#the-custom-teams-c2-channel)
  - [The Teams Installer](#the-teams-installer)
- [Browser Hooks, Session Rider and Traffic Bender](#browser-hooks-session-rider-and-traffic-bender)
- [K8s Attack Paths and Cloud Identities](#k8s-attack-paths-and-cloud-identities)
- [The BOF Designer](#the-bof-designer)
- [BusyBOF and the Container With Nothing in It](#busybof-and-the-container-with-nothing-in-it)
- [Linux and Windows Under the Microscope](#linux-and-windows-under-the-microscope)
  - [Linux and io_uring](#linux-and-io_uring)
  - [Decoding a 16-byte completion](#sixteen-bytes-under-the-microscope)
  - [Overlapping writes](#four-kib-written-and-half-a-kib-missing)
  - [Checking Linux sensor data](#what-i-would-ask-the-linux-sensor-team)
  - [DLLs and Pool Party on Windows](#dlls-and-pool-party-on-windows)
  - [Matching process lifetimes with SQL](#a-join-that-refuses-to-guess)
  - [ETW records and loss counters](#reading-the-etw-record-behind-the-alert)
- [What Would the Blue Team See?](#what-would-the-blue-team-see)
- [How I Ended Up Writing a LaTeX Editor](#how-i-ended-up-writing-a-latex-editor)
- [What I Would Test Again](#what-i-would-test-again)
- [Five Checks You Can Run Offline](#five-checks-you-can-run-offline)
- [Further Reading](#further-reading)

## Where Did the Team Server Go?

Draw a fairly standard C2 setup on a whiteboard and you'll probably put a team server somewhere in the middle. Now wipe it off. Who keeps track of the agents? Who gets to tell them what to do? And where did the screenshot I need for the report just go?

I still want to open a browser, pick an engagement and see what's going on. I also want to close that browser without making everybody else's afternoon unnecessarily exciting.

On my workstation the **Controller** runs the web console, exposes the CLI and keeps the engagement records. A separate local process called **Rascal** looks after the peer connections. They talk to each other over a local inter-process communication (IPC) channel. The other Rascals in the exercise maintain their own connections.

<a href="/images/raccoons-den/tour.gif"><img loading="lazy" src="/images/raccoons-den/tour.gif" alt="From the peer map to the exercise planner and team chat"></a>

In case you're wondering, I named Rascal after the raccoon in Sterling North's book. A young raccoon is called a *kit*, so the name **Kitgen** for the kit generator was pretty much inevitable.

[![The operator console showing the local view of the peer network](/images/raccoons-den/operator-console.png)](/images/raccoons-den/operator-console.png)

Take the refresh button. All I want is a list of peers. From the point of view of the Controller, three things can happen on that little IPC channel.

- **A reply** comes back with the peers my local Rascal knows about.
- **An event** arrives because a peer has just disconnected. Nobody had to ask for it.
- **A result** turns up for something I requested a while ago. A correlation ID tells the Controller which request it belongs to.

Those can all turn up while I'm staring at the same tab. If you've ever had to debug a UI where the last thing to arrive describes the oldest state, you can probably see where this is going.

Here's a timing example. My local Rascal sees a peer called C. The revision numbers in this sketch are my annotations for the order of observations. I'd use this sequence as a UI regression test.

<pre class="mermaid">
sequenceDiagram
    participant U as Console
    participant C as Controller
    participant R as Local Rascal
    U->>C: Refresh
    C->>R: Request 42
    R-->>C: Snapshot 17 includes C
    R-->>C: Event 18 removes C
    C-->>U: Apply event 18
    C-->>U: Delayed snapshot 17 arrives
</pre>

The reply belongs to request 42. That's what the correlation ID tells me. It can't tell me whether the snapshot is still current. In a UI test I'd deliberately delay the snapshot render, deliver the newer event and check that C stays gone. If the screen resurrects C, I can reproduce the problem on one laptop with a pair of recorded messages.

### A Map Is a View From Somewhere

The Go implementation of Rascal uses **libp2p**. [Stream multiplexing](https://libp2p.io/docs/multiplexing-overview/) lets a pair of peers carry multiple logical conversations over one connection. [GossipSub](https://pkg.go.dev/github.com/libp2p/go-libp2p-pubsub) groups messages by topic. The set of peers I'm directly connected to and the set of people interested in a topic can be quite different. There's an experimental transport called **Ratatoskr** that uses the **Yggdrasil** network as an overlay.

I find the easiest way to explain the difference between discovery and connectivity is to draw two groups of machines on a whiteboard and join them with a single line. Now rub out that line. Everybody can still have everybody else's address in their address book. Good luck getting a reply from the other half.

[![A central team server and an example peer mesh side by side](/images/raccoons-den/c2-topologies.png)](/images/raccoons-den/c2-topologies.png)

This is also why I'd be careful with the term *self-healing*. Losing one machine in a densely connected lab might barely make a difference. Lose the only bridge between two groups and you have two perfectly happy little networks. Each can carry on having its own conversation.

<a href="/images/raccoons-den/radar-demo.gif"><img loading="lazy" src="/images/raccoons-den/radar-demo.gif" alt="The radar sweep shows round-trip times for individual peers"></a>

The other fun bit is deciding what to put in the audit log. *Published* is a perfectly reasonable description of something the sender did. Try answering *“Which machines received it?”* from that one line. Now try *“Which ones finished?”*

### Who Gets to Give Orders?

If I let every peer issue commands simply because it managed to join the network, I'd have given every machine participating in an assessment the authority to run the assessment. That would make for a very interesting debrief.

Noise protects the connection between peers. Rascal checks signed commands against trusted **Ed25519** operator keys. There are also checks for expired and duplicate messages. You can have a perfectly healthy encrypted connection to a peer and still reject a command because you don't trust the key that signed it.

Then there's the question I can't answer with cryptography. Was that particular machine still in scope on Friday afternoon? If the customer took it out of scope at lunchtime, a perfectly valid signature at 14:00 is going to be of very little comfort to either of us.

## The German Part of the Go and Rust Story

You'd expect the interesting bits of getting two implementations to agree to involve networking or cryptography. Let me introduce you to the letter **ß**.

Imagine I call a lab exercise `Straße` and somebody else types `STRASSE`. Are those two names equal if we ignore case?

| Comparison | Result |
| --- | --- |
| Go, `strings.EqualFold("Straße", "STRASSE")` | `false` |
| Rust, `"Straße".to_uppercase() == "STRASSE".to_uppercase()` | `true` |

Both functions are doing exactly what they advertise. Go's [EqualFold](https://pkg.go.dev/strings#EqualFold) uses simple Unicode case folding. Rust's [to_uppercase](https://doc.rust-lang.org/std/primitive.str.html#method.to_uppercase) can turn a single character into several. In this example the ß becomes SS.

I picked the German word for *street* to illustrate the problem. The project actually keeps reference data for things like case folding and which characters Go quotes when formatting a string. The Rust tests can compare their output against those expectations, right down to the character that changed.

I particularly like this kind of test because I can read the failure without having to bring up half a lab. It also gives me a very short answer when somebody asks why I didn't just uppercase both strings.

## Two Operators, Two Maps

Back to the missing machine. Imagine a small lab with hosts A, B and C. My colleague and I are running the Red Team side. A Blue Team analyst has agreed to isolate C while we compare what each of us can see.

Before anybody clicks anything, we agree on one very boring detail. In this exercise, the isolation policy is supposed to block **new connections from C to B**. That gives us something we can actually check.

The following timeline is fictional. We'll start with synchronised clocks and UTC event times. The screenshots, endpoint records and policy events are separate sources we've brought together for the debrief.

| Time | Source | Observation |
| --- | --- | --- |
| 10:14:00 | My console | I can see A, B and C. |
| 10:14:00 | EDR console | The analyst requests isolation of C. |
| 10:14:03 | Second console | My colleague can see A and B. |
| 10:14:06 | Endpoint C | Rascal establishes a new connection to B. |
| 10:14:06 | Endpoint B | B accepts the same connection from C. |

How long did it take to isolate C?

Three seconds looks quite convincing if you put the first two screenshots next to one another in a slide deck. There's just one tiny problem. **Did my colleague ever see C in the first place?**

We've got a screenshot from my machine at the time of the request and one from somebody else's machine three seconds later. For all we know, my colleague's map has looked like that since breakfast.

The two endpoint events give us a much better question to take to the Blue Team. What was the state of the isolation policy six seconds after the analyst requested it?

### The Missing Half of the Timeline

Our analyst digs out the local policy history. We also have a little connectivity check between the two lab machines that runs every five seconds. It records the outcome of each new connection independently of the C2.

| Time | Source | Observation |
| --- | --- | --- |
| 10:14:08 | Endpoint C | The endpoint records that it applied the isolation policy. |
| 10:14:10 | Lab check | The next new connection from C to B fails. |
| 10:14:10 | Endpoint C | The isolation policy logs a block for that attempt. |
| 10:14:15 | Lab check | A second attempt fails. |

Now I can give you two numbers. **Eight seconds** elapsed between the request and the endpoint recording the policy change. **Ten seconds** elapsed between the request and our first confirmed block. Our independent check ran at 10:14:05 and 10:14:10. It had no opportunity to observe a block at 10:14:08.

If somebody changes the interval to a minute tomorrow, the first observed failure might suddenly take nearly a minute. I'd hate to be the poor sod who has to explain to management why the EDR got so much slower overnight.

We still haven't said anything about an existing session, a different destination or an exception for a management service. If any of those matter to the customer, they get their own line in the test plan.

That's the bit I find interesting now that I've moved from Red Teaming into Cyber Defense. I can spend ages looking at a graph trying to work out why a dot disappeared. The person sitting on the other side of the exercise may have the one event I need.

### How Accurate Are Those Eight Seconds?

I cheated a little when I synchronised everybody's clocks at the beginning of the exercise. Let's put the uncertainty back.

For this calculation the last successful connection at 10:14:06 and the failed check at 10:14:10 use the same policy scope, with both observations timed on C. Assume enforcement changed once and stayed on. The connection evidence puts that transition somewhere in **(6, 10] seconds** after the nominal start. We know the old state still held at six seconds. We have evidence for the new state by ten. The endpoint's policy event gives us a third observation inside that interval.

Now suppose the EDR console's clock is accurate to ±300 ms and C's clock to ±200 ms, including timestamp precision. The earliest possible policy event is at 7.8 seconds and the latest possible request is at 0.3. Reverse the extremes for the upper bound.

| Quantity | Calculation | Result |
| --- | --- | --- |
| Minimum elapsed time | 7.8 − 0.3 | 7.5 s |
| Maximum elapsed time | 8.2 − (−0.3) | 8.5 s |

The **7.5 to 8.5 seconds** describe the time from the console request to the endpoint's policy record. The connection checks measure the effect on traffic. If we include the ±200 ms uncertainty on C, they bracket the change between 5.8 and 10.2 seconds on our reference timeline. Two different questions, two perfectly defensible answers.

On a single host I'd keep a [monotonic timestamp](https://docs.python.org/3/library/time.html#time.monotonic_ns) for elapsed time alongside UTC for the cross-host timeline. Two machines can agree on UTC and have completely unrelated monotonic clock origins. Subtracting one laptop's uptime from another's is a surprisingly creative way of measuring the SOC.

## What the Team Actually Shares

Remember the screenshot? If I attach it to a journal entry on my Controller and tell a colleague to open the engagement with the same name, we can spend the next five minutes arguing about where I put it.

The standard build keeps an encrypted SQLite database per engagement on the Controller. Different parts of the UI share different bits of that data.

| What we are doing | What gets shared |
| --- | --- |
| Working together on the mesh | Signed chat messages and operator presence |
| Coordinating an engagement | Summary information such as owner, scope and status |
| Taking notes | My journal and its attachments stay with my Controller |
| Editing a report together | Changes to a shared document on the same Controller |

That distinction matters when you're collecting evidence. If the screenshot belongs in the report, I want it in the report project with a caption saying **who saw what, on which machine and when**. A file called `screenshot_final_2.png` is surprisingly unhelpful a week later.

<video controls playsinline preload="none" width="100%" poster="/images/raccoons-den/operator-chat.png" aria-label="Lab tour">
  <source src="/images/raccoons-den/lab-tour.mp4" type="video/mp4">
</video>

*[Lab tour](/images/raccoons-den/lab-tour.mp4) · 1:06 · Watch the team chat at 0:12, the audit log at 0:30 and the report editor at 0:54.*

### Why the Database File Can Look Older Than the UI

The standard engagement store uses SQLite in [write-ahead logging mode](https://sqlite.org/wal.html). A transaction can commit by appending frames and a commit marker to the WAL. A checkpoint transfers pages back to the main database. A reader keeps its own snapshot while the writer carries on.

Imagine I open a report preview and you add a note. My existing read transaction can still show the previous version while a new transaction sees your note. If I copy only the main database file at that moment, your committed note might still be in the WAL.

For a debrief I'd use the application's export and verify that the latest known note is present. For an investigation I'd preserve the consistent store and its associated state under the agreed evidence-handling procedure. A fresh PDF, a database snapshot and a forensic acquisition answer rather different questions.

#### SQLite snapshot experiment

I wanted a test small enough to run without the Controller. The example uses a disposable, unencrypted SQLite database. It exercises the database engine's snapshot behaviour independently of the project's storage layer.

The table contains a single note. After creating it I checkpointed the database and truncated the WAL. Then I held a read transaction open on one connection and committed a change on the other.

<pre class="mermaid">
sequenceDiagram
    participant R as Reader
    participant D as SQLite
    participant W as Writer
    R->>D: BEGIN and read note
    D-->>R: draft
    W->>D: Commit reviewed
    D-->>W: Commit succeeds
    R->>D: Read in same transaction
    D-->>R: draft
    R->>D: COMMIT and read again
    D-->>R: reviewed
</pre>

The first read establishes the [snapshot](https://sqlite.org/isolation.html). Moving that read to *after* the writer commits changes the result even if the reader executed a deferred `BEGIN` beforehand. A surprisingly small change to a test can make the very behaviour we're looking for disappear.

With SQLite 3.55.0 and 4,096-byte pages, the single-row update left a **4,152-byte WAL** in this run. The [on-disk format](https://www.sqlite.org/fileformat2.html#the_write_ahead_log) accounts for every byte.

| Byte range, inclusive | Size | Meaning |
| --- | ---: | --- |
| 0–31 | 32 | WAL header |
| 32–55 | 24 | First frame header |
| 56–4151 | 4096 | One complete database page |

The four bytes at offset 4 within a frame header hold the database size in pages for a commit frame. For other frames that field is zero. In this one-frame WAL the commit field starts at absolute offset **36**. One changed word cost us a whole page. A larger transaction can touch several pages, so dividing a WAL's length by the frame size is a fairly terrible way of counting edits.

When two colleagues disagree about the current text, I'd check whether both are reading the same document, whether one still holds an old database snapshot and whether the PDF came from the current source revision. Only the last of those three problems is fixed by recompiling the report.

## From Threat Intel to a Finding

If you only looked at the network map, you'd probably wonder what on earth an Active Directory browser, a set of threat intelligence feeds and a LaTeX compiler are doing in a C2 framework. Fair enough.

Let's rewind a bit. How did we end up testing a connection between C and B in the first place? Suppose the customer wants to know whether the SOC can contain a compromised workstation before it can affect a particular business service. Someone hands me a threat report, someone else hands me a network diagram and the owner of the business service tells me the diagram is about two years out of date.

I can work with that.

### Picking the Part Worth Testing

I'd start with the threat report and the assumptions we're making about the environment. The intel feeds and recon views help collect the background. **AD Breaker** lets me look at directory objects, permissions and trust relationships. [RaccoonRoute](/raccoon-route-pivoting/) gives me a place to draw the network relationships we want to discuss with the infrastructure team.

<a href="/images/raccoons-den/planner.png"><img loading="lazy" src="/images/raccoons-den/planner.png" alt="Exercise planner showing the scope, phases and rules of engagement"></a>

There's a useful conversation to be had when the diagram says two systems are separated and the service owner says *“Oh, that changed when we moved the application.”* I'd much rather have that conversation on Monday morning than halfway through the debrief on Friday.

For our little exercise, C is the workstation and B stands in for the service. We're assuming that C is already compromised. That decision saves us quite a bit of work and costs us a claim we might otherwise be tempted to make. We've learned absolutely nothing about how well the organisation would have detected initial access.

We'll come back to [Initial Access](#initial-access-before-the-first-check-in) once we've worked out what the account on C can actually do.

### The Colourful Spreadsheet Problem

One place where all of that comes together is the MITRE ATT&CK matrix. Say a threat report mentions screen capture. I add it to the plan. We run out of time on Friday and skip it. How many times did we test screen capture?

**Zero.** And yet I've already got two perfectly good reasons for that technique to show up in the UI.

Raccoon's Den keeps reference intelligence, planned work and performed activity separate. Even if we did take a screenshot, I'd still want to know whether the endpoint logged it, whether the event made it into the SIEM and whether a rule fired. Those are three different questions for the detection engineer.

<a href="/images/raccoons-den/audit-log.png"><img loading="lazy" src="/images/raccoons-den/audit-log.png" alt="Operator log with recorded events and their ATT&CK identifiers"></a>

[![The ATT&CK matrix in the Raccoon's Den console](/images/raccoons-den/attack-matrix.png)](/images/raccoons-den/attack-matrix.png)

One more distinction for our isolation example. The analyst knew in advance when to click the button. We could repeat that test a hundred times and get a beautiful distribution of times from request to first observed block. We still couldn't tell you how long it would take the SOC to spot the activity on its own.

## AD Breaker and the Temporary Group

Let's give the application on B a job. In our fictional lab it produces monthly stock reports. A colleague called Alex helped migrate the reporting service last year and has since moved to a different team. On Monday morning Alex opens the application on C and spots an **Export all stores** button.

The application owner is adamant that Alex was removed from the reporting team in February. The AD admin has the ticket to prove it. Alex would quite like to get on with Monday morning.

This is the sort of thing I had in mind when I put [AD Breaker](https://github.com/BenjiTrapp/RaccoonsDen/blob/main/docs/C2_DEMO.md#ad-breaker) into the console.

### Three People and One Perfectly Good Ticket

AD Breaker brings the directory explorer, permissions, domain trusts, certificate services and posture findings together. For this particular conversation I'd start with the two objects everybody keeps referring to as *the reporting group*. Then a third one turns up.

| Object in our lab | What the directory review turns up |
| --- | --- |
| `Reporting-Team` | Alex's direct membership ended in February, exactly as requested. |
| `Reporting-Export` | B uses this group for the export role. It contains `Reporting-Team` and `Reporting-Migration-Temp`. |
| `Reporting-Migration-Temp` | The migration finished last year. Alex is still a member. |

I have a soft spot for anything in Active Directory with *Temp* in its name. It's one of the few places in IT where you can reasonably expect to find a complete history of a project that finished three years ago.

[AD security groups can contain other groups](https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/understand-security-groups). In a small example like this a table will do. Once the directory team brings several domains and a few hundred relationships to the meeting, I'd use **BOFHound** to export the directory relationships in a BloodHound-compatible format. It saves me trying to draw the whole thing with a mouse while somebody on the call shouts *“Zoom in!”*

<pre class="mermaid">
flowchart TD
    A["Alex"] -. removed in February .-> T["Reporting-Team"]
    A --> M["Reporting-Migration-Temp"]
    T --> G["Reporting-Export"]
    M --> G
    G --> R["Export role on B"]
</pre>

Read the dashed edge as history. The solid path through the migration group is still present in the lab.

Suppose `Reporting-Team` is a security-enabled global group. With the appropriate auditing enabled I'd expect a removal to show up as [Windows Security event 4729](https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/security-best-practices/advanced-audit-policy-configuration). The equivalent removal events for a local group and a universal group are 4733 and 4757. I'd match the member SID and group SID, then check who made the change and when. A ticket number by itself won't tell me which directory object changed.

So, can Alex export the report?

We still need the application team. Some applications resolve nested membership, some consume a list of groups from the identity provider and some maintain a local copy of their roles. The directory can tell us where to look. The application has the record of the authorisation decision.

In our example, the owner confirms that B honours nested membership and finds an export request accepted under Alex's account that morning. We'll come back to that request in a minute. The February ticket was completed correctly. It asked for removal from one group. The business requirement was to remove the ability to export reports across all stores.

I'd put that last sentence into the acceptance criteria for the next offboarding ticket. Otherwise we can fix Alex's membership today and have exactly the same conversation with the next person who leaves the project.

### What About the Rest of the Domain?

The **Posture** view is where I'd take a step back from Alex. A domain policy finding, a trust relationship and a certificate services configuration each need somebody who can explain why they're there. I'd record the affected object, the intended policy, the observed setting and the person who can confirm whether the exception still applies.

<a href="/images/raccoons-den/ad-breaker-posture.png"><img loading="lazy" src="/images/raccoons-den/ad-breaker-posture.png" alt="AD Breaker showing domain policy checks and observed values"></a>

For a finding involving a certificate template, for instance, the PKI team may have a perfectly good reason for keeping it around. The decommissioning plan for the last application that needs it would be a rather useful attachment to the finding. A screenshot of a red row is going to age badly.

## Initial Access Before the First Check-in

There's a fairly substantial hole in the story so far. I gave myself a workstation with a running agent, opened the network map and started the clock. As a Red Teamer I'd have called that an assumed breach. As the guy on the receiving end of the report I'd have a question.

*How much of our security stack did you skip when you gave yourself that machine?*

Quite a bit. The mail gateway, the first interaction with the browser, the identity provider and the colleague who might have picked up the phone and ruined my entire afternoon. I wanted to be able to give each of those parts of the assessment some attention before the first Rascal ever appears on the map.

### What the Initial Access Workspace Covers

The [Initial Access workspace](https://github.com/BenjiTrapp/RaccoonsDen/blob/main/docs/C2_DEMO.md#initial-access) covers document scenarios and the associated delivery artifacts. Several other parts of Raccoon's Den come into play depending on what we're assessing.

| Part of Raccoon's Den | What it contributes | What I'd ask at the debrief |
| --- | --- | --- |
| Recon and OSINT | An inventory of public-facing services and sign-in pages within the agreed scope | Does the application owner recognise the sign-in experience we're discussing? |
| Pretext Designer and library | The context behind a social engineering exercise | Could the recipient verify the request through an independent channel? |
| Email Phishing and Teams Phishing | Separate scenarios for mail and collaboration services | Which system recorded the original interaction, and who received the report? |
| ExcelCoon | A workbook generator for document-based exercises | Can we account for that particular workbook from the mail system to the endpoint? |
| Login Clone and the BitB Designer | A replica sign-in page and a simulated browser window | Can support distinguish what the user saw from what the identity provider received? |
| ClickFix Designer | A scenario involving a page asking the user to take action on the workstation | Did the user stop, report it or perform an action that the endpoint recorded? |

I keep a separate line in the plan for the starting condition. If we've already placed a test agent on C, its first check-in belongs to the lab setup. Giving the phishing exercise credit for that check-in would be a fairly impressive feat of creative accounting.

### ExcelCoon and the Missing Workbook

Of course a framework written by a German eventually had to support Excel.

Let's give **ExcelCoon** its own exercise. For this example the document is an inert workbook containing a fictional stock report and a unique exercise reference. We want to find out whether the SOC can identify every affected test mailbox and account for the copy that reached a workstation. No code needs to run inside Excel to answer either question.

At the debrief the mail admin tells me the workbook is in quarantine. Alex tells me it's sitting in the Downloads folder on C. Both offer to share their screens.

Here's the fictional timeline from a separate run. All times are UTC.

| Time | Record | Observation |
| --- | --- | --- |
| 09:00:00 | Mail trace | The same message has two test recipients, Alex and Sam. |
| 09:00:03 | Delivery records | Alex's copy reaches the inbox. Sam's copy goes straight to quarantine. |
| 09:01:14 | Endpoint C | A file creation record matches the lab workbook's digest. |
| 09:02:06 | Service desk | Alex reports the message and includes its reference. |
| 09:04:30 | Mail remediation | The mail team successfully moves Alex's copy to quarantine. |
| 09:05:00 | Endpoint C | The workbook is still present on disk. |

<pre class="mermaid">
flowchart TD
    M["One message"] --> A["Alex / inbox"]
    M --> S["Sam / quarantine"]
    A --> F["File on C"]
    A --> R["Alex reports it"]
    R --> Q["Mail quarantined"]
    F --> D["File still present"]
</pre>

The mail admin is looking at the current location. Alex is looking at a copy saved on C more than three minutes before the mail team intervened. The two records I'd hate to lose are the original delivery decision and the time of the file creation. Without them the final screenshot makes it look as though the gateway stopped both copies.

### Joining the Evidence in Defender XDR

In an environment with Defender for Office 365 telemetry, I'd start with three tables. These are records I'd ask the Blue Team for during the review. The example uses no automatic connection between Raccoon's Den and the tenant.

- [EmailEvents](https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-emailevents-table) gives me the original `DeliveryAction` and `DeliveryLocation`. I'd keep the latest location in a separate column where available.
- [EmailAttachmentInfo](https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-emailattachmentinfo-table) gives me the attachment metadata. Microsoft notes that `SHA256` is often empty. In that case I'd record the limits of the match. Two files called `stock.xlsx` are hardly a rare occurrence in a retail company.
- [EmailPostDeliveryEvents](https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-emailpostdeliveryevents-table) gives me the later action, its timestamp and `ActionResult`. I'd check whether the remediation succeeded before ticking the box.

Here's a small bug worth reproducing in your reporting pipeline. Give the delivery table two rows for the same `NetworkMessageId`, one per recipient. Give the attachment table one row per recipient for that same workbook. Join on the message ID alone and you get **four rows**. Alex has just acquired Sam's attachment record and vice versa.

For this fixture, joining on both `NetworkMessageId` and `RecipientEmailAddress` gives us the two expected rows. If the message contains several attachments, I'd keep a separate attachment count. If the mail team took several actions, I'd keep those on a timeline. Counting rows after joining all three tables is a splendid way to discover you have more affected employees than people on the payroll.

For a link-based exercise I'd look at [UrlClickEvents](https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-urlclickevents-table) as well. The `Workload` field helps distinguish Email, Office and Teams. A recorded click, an allowed navigation and an authenticated session are three separate observations.

### What Counts as Initial Access?

[MITRE ATT&CK](https://attack.mitre.org/tactics/TA0001/) gives us a vocabulary for the exercise. An attachment, an email link and a message through a third-party service have separate entries under [Phishing](https://attack.mitre.org/techniques/T1566/) (T1566.001, T1566.002 and T1566.003). I'd map [User Execution](https://attack.mitre.org/techniques/T1204/) separately when the evidence supports it. An inert workbook in a download folder doesn't establish execution.

For a watering hole scenario I'd start the review at the website the user visited during their normal working day. [Drive-by Compromise](https://attack.mitre.org/techniques/T1189/) is the relevant scenario to consider there. Forcing every web event into an email timeline would send the mail team hunting for a message that never existed.

For Alex and Sam I'd put the following in the report.

> The gateway quarantined one of two copies before inbox delivery. Alex reported the delivered copy 123 seconds after delivery. Mail remediation succeeded 144 seconds after the report. At 09:05 the test workbook remained on C. The exercise established file delivery and reporting. It did not establish execution or account access.

Back in Raccoon's Den I'd open the journal on my Controller, record the exercise reference and the digest of the workbook we supplied, then attach the two redacted delivery records. I'd leave the endpoint check open until someone can account for the file on C. A screenshot of the quarantine folder would close only the mail part of the exercise.

That leaves us with a very practical question for the next run. When the mail team closes its ticket, who checks the workstation?

## Pretext, Login Clone, BitB and ClickFix

For the next tabletop I'd swap the workbook for a browser interaction and give the service desk the opening move.

Imagine they get the following ticket from the person sitting in front of C.

> I got a message from IT. There was a second window asking me to sign in. I closed the tab and the window disappeared as well. I've still got the message. Do you want it?

Yes, please. And whoever wrote that ticket has just done us a massive favour by including the bit about closing the tab.

I'd use the designers in Raccoon's Den to walk through different versions of that conversation as part of the exercise. For this tabletop exercise the company, accounts and screenshots are fictional. Nobody has to enter a password or run anything.

### Pretext Designer

The **Pretext Designer** is where the story behind the interaction lives. A pretext is the explanation someone gives you for why they're getting in touch and why the request they're making should make sense. The framework has a library of pretexts, which comes in handy when several people are reviewing the same scenario.

Take the first sentence of our ticket. *“I got a message from IT.”* Which IT? Our own service desk? The company that looks after the application? Somebody whose display name happens to be IT?

I'd get the actual service desk involved here. They can usually tell me in about thirty seconds how a colleague is supposed to verify a request. Then I'd ask them to show me where I can find those instructions from a laptop I can no longer sign in to.

If the instructions are behind the very login I'm calling about, we've already got a finding. We haven't even opened a browser yet.

### Login Clone

**Login Clone** deals with the sign-in page itself. It gives the team a replica to review alongside the legitimate sign-in experience. What interests me in our example is how quickly three different people can mean three different things by *“I saw the login page.”*

The person on C remembers what the page looked like. The proxy logged a visit to a web address. The identity team wants to know whether a sign-in request ever reached the identity provider.

I'd put the screenshot, the corresponding browser history entry and the identity provider's sign-in records next to one another. If there's no matching sign-in, that may be entirely consistent with what the person reported. They closed the tab. I'd be rather annoyed if somebody closed their ticket as a false positive because the identity team couldn't find a failed login.

### Browser in the Browser

The **Browser in the Browser (BitB) Designer** adds a particularly nasty wrinkle to the usual advice about checking the address bar. In a [BitB simulation](https://www.huntress.com/cybersecurity-101/topic/browser-in-the-browser-attack), the apparent second window, including its address bar, is part of the page.

I quite like asking people which address bar they checked. It's a perfectly reasonable question once you've seen the entire browser. It's almost impossible to answer from a screenshot cropped down to the little sign-in box.

That's why I'd keep a redacted view of the entire browser in the exercise notes. The bit I would normally crop away to make the screenshot fit nicely into the PDF is precisely the bit the analyst needs. The disappearing window is a useful clue. On its own it doesn't establish what the page was doing.

### ClickFix Designer

For the **ClickFix Designer**, change the last part of the ticket.

> The page wanted me to fix something on my laptop. I closed it and called you instead.

I'd be quite happy with that outcome. [ClickFix](https://attack.mitre.org/techniques/T1204/004/) relies on getting someone to carry out an action on their own machine under the impression that they're resolving a problem. The question for the analyst has shifted from *“Was there a sign-in?”* to *“Did anything run on C?”*

In the tabletop version I'd hand the analyst a browser event and the ticket. If they ask for endpoint telemetry, I'd give them the records for the same time window and ask what they can establish.

| What we have | What I'd put in the case notes |
| --- | --- |
| The employee reported the page and stopped | The reporting process worked in this exercise. |
| Endpoint records cover the interval and show no matching activity | We found no evidence of execution in the records reviewed. |
| The endpoint stopped sending events before the page opened | We can't establish the outcome from endpoint telemetry. |

That first row deserves a bit more love in assessment reports. If somebody spots the problem, phones the right number and gives the SOC enough information to investigate, I'd like to see that in the executive summary. Otherwise the only person who did everything right gets a footnote in a spreadsheet counting clicks.

## Three Microsoft Teams Scenarios

Somewhere in the middle of the assessment I get a call.

> We've got an alert for Teams on C. Was that you lot?

I've got a locally installed application, a Microsoft 365 tenant, a meeting in ten minutes and, apparently, an incident. I'm going to need a slightly more specific question.

There are three ways Microsoft Teams comes into play in Raccoon's Den. **Teams Phishing** is about an interaction with a person. The **custom Teams C2 channel** is about communication between software components. The **Teams installer scenario** concerns the software package that landed on the endpoint. Three different parts of the framework, three very different conversations with the Blue Team.

Before anyone asks, the signed chat between operators I mentioned earlier runs over our own mesh. You can quite happily spend the afternoon arguing about Teams in Raccoon's Den without opening Teams.

### Teams Phishing and the Message From IT

Remember the service desk ticket? I'd like to add a single word to it.

> I got a **Teams** message from IT.

We still know remarkably little. Was it a chat with somebody from our organisation? A guest in the migration team? A post in a channel shared with the supplier? Alex may quite reasonably refer to all three as *“the chat with the project people.”*

These are the variations I'd bring to a Teams Phishing tabletop with the Microsoft 365 team. They're collaboration contexts to review. Which ones apply will depend on the tenant and the scope of the exercise.

| Where Alex remembers seeing it | What I'd want to establish |
| --- | --- |
| Internal one-to-one chat | Which account sent it, and does the account owner recognise the conversation? |
| Group chat | Who was in the conversation at the time, and when did the membership change? |
| External chat or call | Which organisation did the other participant belong to? Was this an expected contact? |
| Standard or private channel | Which team and channel were involved? Who had access to that particular channel? |
| Guest in the project team | Which guest account was involved, who sponsored it and when was its access last reviewed? |
| Channel shared with a supplier | Which organisation shared the channel, and which identities had access through that relationship? |
| Meeting chat or follow-up call | Which meeting was it, who organised it and which participants can we account for? |
| App, bot or workflow notification | Which app produced the post? Who owns the [workflow](https://learn.microsoft.com/en-us/microsoftteams/platform/webhooks-and-connectors/what-are-webhooks-and-connectors), and was there a corresponding run? |

The difference between a [guest and an external contact](https://learn.microsoft.com/en-us/microsoftteams/communicate-with-users-from-other-organizations) has a practical consequence for our migration story. An admin can quite correctly tell me there's no guest account for the supplier. [Shared channels can use B2B direct connect](https://learn.microsoft.com/en-us/microsoft-365/enterprise/external-guest-access#shared-channels), so I'd still want to look at the channel membership.

For the debrief I'd put the original report next to the [Teams audit records in Purview](https://learn.microsoft.com/en-us/purview/audit-teams-audit-log-events). Depending on what's available in the tenant, entries such as `ChatCreated`, `MemberAdded`, `MessageSent` and `MeetingParticipantDetail` can help reconstruct the conversation. Microsoft documents the conditions for each in the [audit activity reference](https://learn.microsoft.com/en-us/purview/audit-log-activities). I'd check the actual collection and retention window before making promises about last February.

And I'd keep one number that tends to disappear from phishing reports. How long did it take from Alex reporting the message to the service desk getting it in front of somebody who could investigate it?

#### Why I kept the thumbs-up

The [Microsoft Graph chatMessage schema](https://learn.microsoft.com/en-us/graph/api/resources/chatmessage?view=graph-rest-1.0) contains a rather nice trap for anyone building an incident timeline. A message ID is scoped to its conversation or reply thread. The same ID can occur elsewhere. And `lastModifiedDateTime` can move when somebody adds or removes a reaction.

Consider this little extract from the fictional service desk case. The IDs are shortened and the times are UTC.

| Chat | ID | Created | Last modified | Last edited | Observation |
| --- | --- | --- | --- | --- | --- |
| Support | 17 | 10:01:00 | 10:01:00 | null | Original message |
| Project | 17 | 10:01:10 | 10:01:10 | null | Different conversation |
| Support | 17 | 10:01:00 | 10:02:30 | null | A thumbs-up appears |

There are three observations, two messages and no recorded text edit. Deduplicate on `id` and we've lost a message. Count every modification as an edit and we've just accused the service desk of changing the evidence.

For a chat I'd preserve the tenant, chat ID and message ID together. For a channel reply I'd keep the team, channel, parent message and reply IDs. Then I'd keep the observation time separately so that a later version doesn't silently replace an earlier one. The Graph resource and the Purview audit record also have different jobs. I'd check the actual fields in each export before joining them.

### The Custom Teams C2 Channel

Now give the same ticket to the network team. They can see traffic to Microsoft services from C. Alex has been in a Teams meeting for the last forty minutes. So have I. At this point we've established that we both work in IT.

The **custom Teams C2 channel** is a separate communication option in Raccoon's Den. The defensive question is whether the incident team can attribute a particular exchange to the software and identity responsible for it. A destination shared by half the company makes a pretty poor incident description.

I'd ask three colleagues to bring one record each to the debrief.

- The endpoint analyst brings the process and account associated with the connection on C.
- The Microsoft 365 admin brings the corresponding tenant activity, including the app or user identity where available.
- The exercise lead brings the Controller's time-stamped record of what the lab was doing.

Here's how I'd spot the wrong clock. Suppose a tenant event occurred at 10:13:57, the collector first read it at 10:14:04 and the SIEM indexed it at 10:14:19. Using [Elastic Common Schema](https://www.elastic.co/docs/reference/ecs/ecs-event) conventions, those are `@timestamp`, `event.created` and `event.ingested` respectively.

That's seven seconds to collection and a further fifteen to ingestion. Sort by ingestion time and an event from **three seconds before** our isolation request appears **nineteen seconds after** it. Setting every screen to UTC won't fix that. All three clocks were right.

The [project overview](https://github.com/BenjiTrapp/RaccoonsDen#transport-and-communication) also mentions a **Teams log channel**. I'd label a log entry according to the event it records. A notification saying that an exercise started establishes considerably less than a verified request and its corresponding result. Counting every log message as a completed C2 exchange would make for some spectacular statistics.

### The Teams Installer

The third ticket comes from desktop engineering. Somebody installed Teams on a lab workstation. Teams opens, the meeting works and our fictional user has already forgotten about the installation.

The **installer scenario** covers a Teams installer containing an additional exercise payload or implant. I'd keep that specimen confined to the isolated lab. The comparison I'd like to see in the report is between the approved deployment and the specimen the analyst examined.

For a Windows estate using [Microsoft's bulk deployment](https://learn.microsoft.com/en-us/microsoftteams/teams-client-bulk-install), the bootstrapper and the Teams MSIX package are separate artifacts. That's a surprisingly important detail when someone sends you a screenshot of a valid Microsoft signature and closes the ticket.

*Which file did you check?*

| Question | Evidence for the review |
| --- | --- |
| What did desktop engineering approve? | Distribution record, approved release and package identity |
| What arrived on C? | Origin, file hash and signature status for each artifact examined |
| What ran during installation? | Time-aligned process history and the deployment system's record for C |
| What remained afterwards? | Installed package inventory and any changes the approved deployment doesn't account for |

The fact that the Teams client launched tells me the Teams client launched. I would still quite like an explanation for the other file.

Back to the original call. If the analyst now says *“We've got an unapproved installer on C, the package ID is in the ticket and here's the deployment record we compared it with”*, I can give them a useful answer before my next meeting. Probably.

## Browser Hooks, Session Rider and Traffic Bender

Back to Alex and the export button in our isolation exercise. At the debrief somebody opens the application audit log and finds a completed export at **10:14:12**.

Hang on a minute. Didn't we just spend half a blog post establishing that the endpoint blocked a new connection to B at 10:14:10?

These two seconds are going to keep us busy for a bit.

### Browser Hooks

**Browser Hooks** is the browser instrumentation part of Raccoon's Den. For this exercise I'm interested in what happened inside the test page. A screenshot tells me that the export button was visible. The page can also give us an observation of when someone interacted with it and what the UI displayed afterwards.

There's a surprisingly large difference between *“Alex clicked Export”* and *“Alex downloaded the stock report.”* In our little application the button changes to *Preparing report…* as soon as the click handler runs. The developer who wrote it was kind enough to make the application feel responsive. They've also given the incident response team a small heart attack.

For the lab I'd keep the time, the page action and a made-up request reference. The stock figures, form contents and session cookies can stay out of my journal. The [OWASP logging guidance](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html#data-to-exclude) is worth a read before you start attaching browser traces to tickets.

### Traffic Bender

**Traffic Bender** is the web traffic workbench. It has a request history and facilities for inspecting, editing and replaying HTTP messages. For this review the interesting bit is already in the history. The application returned `202 Accepted` and a job reference, `stock-417`.

[HTTP 202](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.3.3) is a lovely little status code to find in an incident timeline. The server accepted the request for processing. We get to ask somebody else how it ended.

Here are the additional records from our fictional exercise. I've lined up the observations from the page, the web traffic and the application team's logs by hand.

| Time (UTC) | Source | What happened |
| --- | --- | --- |
| 10:13:55 | Test page on C | The page records a click on **Export all stores**. |
| 10:13:56 | Application audit | B records the export role decision and queues the job. |
| 10:13:57 | Traffic Bender | B returns `202 Accepted` for job `stock-417`. |
| 10:14:00 | EDR console | The analyst requests isolation of C. |
| 10:14:10 | Endpoint C | The independent connectivity check is blocked. |
| 10:14:12 | Worker log | The worker finishes writing the file for `stock-417`. |

<pre class="mermaid">
sequenceDiagram
    participant C as Host C
    participant B as Service B
    participant W as Worker
    participant L as Audit logs
    C->>B: 10:13:55 Export
    B->>W: 10:13:56 Queue stock-417
    B-->>C: 10:13:57 HTTP 202
    C->>L: 10:14:08 Policy applied
    C->>L: 10:14:10 New connection blocked
    W->>L: 10:14:12 File written
</pre>

The identifier I want at the HTTP boundary is the application job ID. In a distributed trace I'd also keep the [W3C trace ID](https://www.w3.org/TR/trace-context/#trace-id) and the span that accepted the request. The trace ID groups related spans. The job ID lets the operator look up the export even if the worker starts a fresh trace. If a failed job gets a second attempt, I'd keep the attempt number as well. Otherwise it's remarkably easy to start the stopwatch on Monday's failure and stop it on Tuesday's retry.

The worker had been happily getting on with its job while we were all looking at the network map. It didn't need another connection from Alex's workstation to finish writing the file.

The next thing I'd ask for is the download history for that particular report. If the application hands the file off to object storage, I'd want the corresponding access records from there as well. So far we can account for the creation of one file. We have no evidence in this timeline that anybody retrieved it.

### Session Rider

**Session Rider** covers browser session and replay scenarios. The question I'd put to the application owner is wonderfully simple. *“When you say you've signed Alex out, which system signed Alex out?”*

Take an application that uses Microsoft Entra ID and maintains its own session. [Microsoft documents the distinction](https://learn.microsoft.com/en-us/entra/identity/users/users-revoke-access#session-tokens-cookies) between the identity provider's session and the one the application issues. The application controls the lifetime of its own session.

Imagine we correct the group membership and confirm that a fresh sign-in no longer offers the export role. Alex still has the original application tab open. What should happen to that session? And who is responsible for a report that's already sitting in the queue?

I'd split the review into three decisions.

| Decision | Who can show us the outcome? |
| --- | --- |
| Has the directory change reached the application? | The identity team and the application owner can compare the current membership with the role B evaluated. |
| Has B stopped accepting export requests from the existing session? | The application team can show the session history and the subsequent authorisation decision for the lab account. |
| Should an accepted job survive access removal? | The business owner sets the policy. The worker's audit trail tells us what happened to the job. |

That third row tends to get interesting. A monthly inventory report and an urgent recall list might have very different requirements, even if the same piece of software generates both.

## K8s Attack Paths and Cloud Identities

At this point the colleague responsible for B tells me the export worker moved to Kubernetes six months ago. Remember the network diagram from the beginning of the assessment? We've just found the missing box.

**K8s Attack Paths** puts workloads, service accounts and role bindings into a graph. What I want to know about `stock-417` is which workload processed it and which identity that workload used. Alex requested a report. A piece of software wrote the file. I'd expect to see different names in those two audit records.

There's a catch here that has very little to do with raccoons. A [Kubernetes RoleBinding](https://kubernetes.io/docs/reference/access-authn-authz/rbac/#rolebinding-and-clusterrolebinding) tells me about permissions granted through Kubernetes RBAC. The cloud storage service makes its own access decisions. Raccoon's Den also has assessment views for AWS and Azure workload identities. I'd bring the relevant cloud identity into the review and ask the storage team which principal actually wrote the object.

### Which Audit Log Owns This Request?

A [Kubernetes audit event](https://kubernetes.io/docs/reference/config-api/apiserver-audit.v1/) describes a request to the Kubernetes API server. One request can produce several [audit stages](https://kubernetes.io/docs/tasks/debug/debug-cluster/audit/). If the policy records both `RequestReceived` and `ResponseComplete`, two records with the same `auditID` can describe a single request.

Take a synthetic API request with `auditID=a17`. The client reads a pod record. Our policy retains both of the following stages.

| Stage | requestReceivedTimestamp | stageTimestamp | responseStatus.code |
| --- | --- | --- | --- |
| `RequestReceived` | 10:13:59.240 | 10:13:59.241 | absent |
| `ResponseComplete` | 10:13:59.240 | 10:13:59.278 | 200 |

That's one request. The API server recorded **38 ms** between receipt and response completion. Subtract the two stage timestamps and you get 37 ms, which excludes the first millisecond. Neither value measures how long the client took to process the response.

I'd group by cluster and `auditID`, retain the stage on every record and check the audit policy before interpreting an absent field. With the `Metadata` level, the request and response bodies are deliberately absent. A successful read of a pod record tells me very little about what the application inside the pod was doing.

Here's the mistake I'd make if I tried to use that ID everywhere. A pod already running can write to object storage without asking the Kubernetes API server to handle the write. The storage service has its own request ID.

<pre class="mermaid">
flowchart TD
    J["Job stock-417"] --> W["Worker log"]
    W -->|"pod UID"| P["Pod record"]
    P --> S["Service account"]
    W -->|"object key and version"| O["Storage audit"]
    O --> I["Cloud principal"]
    S --> F["Check identity mapping"]
    I --> F
</pre>

In this example I'd use the worker record to connect the pod UID with the object key and version. Then I'd compare the workload's identity mapping with the principal in the storage audit record. A pod name can be reused. So can `monthly-report.csv`. If storage versioning is off, I'd ask for the provider's request ID and the writer's matching record before attributing an overwrite to this particular run.

I'd ask the developers for one small change in the next release. Please put the job reference in the support view as well. It'll save the next person on call from trying to distinguish twelve files called `monthly-report.csv` at three in the morning.

## The BOF Designer

Meanwhile, somewhere else in the same application, there's a C editor. I did warn you about the scope of this project.

A **Beacon Object File (BOF)** is a compiled object module that a compatible host can load and run inside its own process. If you're used to starting a little command line utility and finding it afterwards in a process tree, that last bit makes quite a difference.

The [BOF Designer](https://github.com/BenjiTrapp/RaccoonsDen/blob/main/docs/C2_DEMO.md#bof-designer) brings the template library, C source editor, code checks and compiler into the console. The distinction I care about most when reviewing a module is the one between the compiler telling me it finished and the operating system telling me what actually happened.

### An Object File Is Only Half the Story

On Windows the [PE and COFF specification](https://learn.microsoft.com/en-us/windows/win32/debug/pe-format#coff-relocations-object-only) distinguishes the relocatable object a compiler produces from a linked image. An object can contain code, data, a symbol table and relocation records describing references that still need to be resolved. The machine field tells me which architecture the compiler targeted. The symbol table tells me about names in that build. Neither field tells me that a particular function ran.

I keep three identifiers apart in the evidence folder. The source revision identifies the code we reviewed, the object digest identifies the compiler output and the host image digest identifies the executable the endpoint observed. Rebuilding the same source with a different compiler can change the second one while leaving the first and third untouched.

### Where Did My Process Go?

Imagine a harmless lab module whose entire job is to return a fixed exercise identifier. I've got a successful build, a screenshot of that identifier in the console and a colleague from the SOC who can't find a new process with the name of the object file.

All three observations can be correct.

A process creation event tells me when the host started. That might have been half an hour before anybody ran the test. For an in-process module I'd look at the existing host's activity during the exercise window. With our deliberately boring example, there's very little for it to do. A missing child process would be a pretty odd reason to open a detection gap.

I'd keep three things together in the journal.

| Question | Evidence I'd keep |
| --- | --- |
| Which build are we talking about? | Source revision, object hash, target platform and architecture |
| What did the lab run return? | Host identity, time of the run and the expected exercise identifier alongside the actual result |
| What could the SOC observe? | The host process timeline, the sensors that covered the interval and any related alert IDs |

There's a practical reason for keeping the platform in there. The Windows loader deals with COFF objects. The Linux and macOS implementations have their own object formats and depend on cgo. A green build on my laptop tells the colleague testing a different platform remarkably little about their afternoon.

The [verification notes](https://github.com/BenjiTrapp/RaccoonsDen/blob/main/docs/wiki/Verification-Status.md) make a distinction I wish more project READMEs made. Generating source, compiling an artifact and observing it run are separate milestones. For a Purple Team exercise I'd add a fourth. **Could the analyst independently explain what happened?**

## BusyBOF and the Container With Nothing in It

The colleague looking after our Kubernetes export worker has a perfectly reasonable objection to my Windows screenshots. *“Lovely. Have you seen what's actually in our container image?”*

Very little, as it turns out. Quite deliberately.

[BusyBOF by cmprmsd](https://github.com/cmprmsd/BusyBOF) takes the BusyBox idea to Unix-like systems in the BOF world. It implements familiar utility functions as Beacon Object Files. Minimal containers, Kubernetes pods and small VM images make the distinction between an executable and a piece of functionality particularly easy to explain.

Imagine two screenshots of the same harmless lab result. Both show the name of the test workload. One came from a standalone utility. The other came from a module running inside an existing host process. Hand just the cropped output to a colleague and ask which one they are looking at.

We've managed to recreate the problem with the two browser windows, only this time in a terminal.

I'd keep the image digest, [pod UID](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/), container identity and host process alongside that result. Our monthly reporting job might have finished and the pod might have disappeared by the time the SOC picks up the ticket. *“It was the pod called reporting”* is going to be about as useful as *“the guy from IT sent it.”*

BusyBOF deserves its own credit here. It's a separate project. When reviewing the BOF catalogue I'd distinguish an upstream reference from an object included in a particular build and from a module somebody actually tested on that platform.

## Linux and Windows Under the Microscope

The web server accepted a job, the worker did the work and the audit log recorded the result. I'd like to zoom in on the word *finished*. On Linux it takes us to a pair of shared queues. On Windows we'll run into a process ID that belongs to two different processes over the course of the morning.

### Linux and io_uring

At 10:14:12 the worker says *“export complete”*. If I ask the Linux team when the write finished, I'm going to get a perfectly reasonable question back.

*Which write?*

Let's take the last 4 KiB of Alex's report and follow them through [io_uring](https://man7.org/linux/man-pages/man7/io_uring.7.html). The numbers below are a worked example for a Linux worker using ordinary buffered file I/O. They're small enough to check on a napkin. The worker is part of our fictional application, so please don't read this as a benchmark of Rascal or a particular EDR.

#### What actually sits in the rings?

[io_uring_setup(2)](https://man7.org/linux/man-pages/man2/io_uring_setup.2.html) creates a ring instance and returns a file descriptor. In the conventional layout the application uses the offsets returned by the kernel to map the queue state and the submission entries into its address space. The application and kernel can now exchange descriptions of work and results through shared memory.

There are three things worth drawing separately. In the default layout, an entry in the **submission queue** holds an index into an array of **submission queue entries** (SQEs). The **completion queue** contains the actual completion queue entries (CQEs). For this write the file data lives in a separate buffer.

<pre class="mermaid">
flowchart TD
    S["Submission ring"]
    S -->|"index"| E["SQE array"]
    E --> K["Kernel"]
    B["File data buffer"] --> K
    K -->|"posts result"| Q["Completion ring"]
    Q -->|"CQE"| W["Worker checks result"]
</pre>

For an ordinary write, the SQE describes the operation (`opcode`), open file (`fd`), file offset (`off`), buffer address (`addr`) and byte count (`len`). The application supplies a 64-bit value called [`user_data`](https://man7.org/linux/man-pages/man3/io_uring_sqe_set_data.3.html). The kernel copies that value into the corresponding completion. In our example the worker uses a different number for each outstanding request.

The CQE gives us `user_data`, a signed result called `res` and operation-specific `flags`. It doesn't repeat the original offset, length or job name. If I throw away the submission record, a completion reading `user_data=71, res=1536` leaves me with a lovely pair of integers and very little to tell the customer.

#### Who owns head and tail?

On the submission side the application advances the tail as it publishes work. The kernel advances the head as it consumes entries. On the completion side the roles reverse. The kernel publishes results at the tail and the application advances the head after reading them.

Take an eight-slot submission ring with a head of 6 and a tail of 9. There are three pending entries. The corresponding physical slots are **6, 7 and 0**. The counters keep moving while the array wraps around. For this ring the slot is `counter & 7`. At counter 8 we're back at slot zero.

This is why a queue slot makes a lousy request ID. The kernel can finish reading a submission descriptor and free up that slot while the write it describes is still in flight. The worker has to keep the write buffer valid and its contents stable until the operation finishes.

There's also a memory-ordering detail hidden in that innocent word *publishes*. In the usual single-producer example the producer finishes writing the entry before publishing the new tail with release semantics. An acquire load of that published value lets the consumer see the corresponding entry contents. Wrapping the index with a bit mask solves a different problem. It can't make a half-written descriptor safe to read.

In the normal non-polling case, [io_uring_enter(2)](https://man7.org/linux/man-pages/man2/io_uring_enter.2.html) can notify the kernel about a batch and optionally wait for completions. A return value of two tells me that the kernel consumed two submissions. I still need the CQEs to find out what happened to the bytes.

#### Sixteen bytes under the microscope

Here is the completion for request 71 in our synthetic trace. I used the standard 16-byte `struct io_uring_cqe` layout and little-endian byte order. We can work through it without opening a ring.

| Offset | Hex bytes | Field | Value |
| --- | --- | --- | ---: |
| 0–7 | `47 00 00 00 00 00 00 00` | `user_data`, unsigned 64-bit | 71 |
| 8–11 | `00 06 00 00` | `res`, signed 32-bit | 1536 |
| 12–15 | `00 00 00 00` | `flags`, unsigned 32-bit | 0 |

I checked the local Linux headers with `sizeof` and `offsetof`. The base structure measured 16 bytes and the fields started at 0, 8 and 12. Here's how I decode the fixture with Python's [struct module](https://docs.python.org/3/library/struct.html#byte-order-size-and-alignment).

```python
import struct

cqe = struct.Struct("<QiI")
raw = bytes.fromhex("47 00 00 00 00 00 00 00 00 06 00 00 00 00 00 00")
assert cqe.size == len(raw) == 16
assert cqe.unpack(raw) == (71, 1536, 0)
```

The lowercase `i` matters. Replace the four result bytes with `fb ff ff ff` and the signed result is −5. Read the same bytes as an unsigned integer and you get 4,294,967,291. Both interpretations consume exactly four bytes. A record-length check will happily pass either one.

I'd also want the capture format written down before decoding a second entry. The [setup flags](https://man7.org/linux/man-pages/man2/io_uring_setup.2.html) allow other layouts, including 32-byte completions. A parser that blindly advances 16 bytes through a file of 32-byte entries will invent a completion between every pair of real ones.

Even with the layout sorted, the ID can still change on the trip to the SIEM. Take `9007199254740992` and `9007199254740993`. They are different unsigned integers. Convert them both to IEEE 754 binary64 and they compare equal. [RFC 8259, section 6](https://www.rfc-editor.org/rfc/rfc8259#section-6) explains the interoperable integer range. That's why my JSON fixture below uses decimal strings for request IDs.

#### The curious case of the missing 2,560 bytes

Our national report is 12 KiB long. We've already accounted for its first 8 KiB. At the same time the worker is writing a separate 512-byte report for the canteen. These are independent, single-shot writes to two different local files. The IDs and results below are synthetic.

| Request ID | Job | Offset | Requested | Completion order | Result |
| --- | --- | ---: | ---: | ---: | ---: |
| 71 | `stock-417` | 8192 | 4096 | 2 | 1536 |
| 72 | `stock-418` | 0 | 512 | 1 | 512 |
| 73 | `stock-417` | 9728 | 2560 | 3 | 2560 |

<pre class="mermaid">
sequenceDiagram
    participant A as Worker
    participant K as Linux
    participant L as Job log
    A->>K: 71 / request 4096 bytes
    A->>K: 72 / request 512 bytes
    K-->>A: 72 / wrote 512
    A->>L: 418 / all bytes written
    K-->>A: 71 / wrote 1536
    A->>L: 417 / 2560 outstanding
    A->>K: 73 / request remainder
    K-->>A: 73 / wrote 2560
    A->>L: 417 / all bytes written
</pre>

Request 72 finishes first. Good news for the canteen. Request 71 returns a positive number as well, but it's a [short write](https://man7.org/linux/man-pages/man2/write.2.html). Its bytes occupy offsets 8192 through 9727 inclusive. The next unwritten byte is at **8192 + 1536 = 9728**. Request 73 accounts for the remaining **4096 − 1536 = 2560** bytes.

If the worker had logged success for every non-negative result, we'd have declared victory with a 9,728-byte national report. If we'd summed the requested lengths for that job, we'd have counted the outstanding 2,560 bytes twice. Both dashboards would have looked quite convincing.

The [write completion contract](https://man7.org/linux/man-pages/man3/io_uring_prep_write.3.html) is precise. A negative `res` encodes the negated error number. You read the result on that CQE rather than consulting the thread's current `errno`. For a positive-length write a zero result means no progress. The expected length is still outstanding.

One more wrinkle. We've deliberately picked one-shot requests here. With a multishot operation, `IORING_CQE_F_MORE` tells the consumer to expect further completions for that request. And [marking a CQE as seen](https://man7.org/linux/man-pages/man3/io_uring_cqe_seen.3.html) gives the ring space back. It says absolutely nothing about the health of the export.

#### Four KiB written and half a KiB missing

Now for the mistake I'd expect to survive a code review. Leave both results alone and change just the offset of request 73. Both runs still report **1,536 + 2,560 = 4,096** successful bytes.

I use half-open intervals below. The left edge belongs to the write and the right edge is the first byte after it.

| Case | Request 71 | Request 73 | Distinct bytes covered | Uncovered range |
| --- | --- | --- | ---: | --- |
| Correct | [8192, 9728) | [9728, 12288) | 4096 | None |
| Overlap | [8192, 9728) | [9216, 11776) | 3584 | [11776, 12288) |

In the second run, 512 bytes were written twice. Another 512 bytes at the end were never covered by either write. If the file had already been sized to 12 KiB, even checking its length would let this one through.

For this fixture I sort successful writes by offset and walk a cursor from 8192 to 12288. A start beyond the cursor leaves a gap. Otherwise the cursor advances to the furthest end seen so far. The crucial operation is `max(cursor, offset + result)`. A duplicate or a smaller write inside an earlier one must never move the cursor backwards.

This gives me coverage of a fixed byte range on one file version. It can't tell me which data won a concurrent overwrite. I'd compare the final contents with the expected lab output before signing off on that test.

#### When can I tell Alex the file is safe?

For a buffered write the kernel may have accepted the data into the page cache. A later writeback error can still spoil the afternoon. If the requirement includes surviving a crash, I'd look for the result of the relevant [fsync(2)](https://man7.org/linux/man-pages/man2/fsync.2.html) after all the writes. Making a newly created name durable can also require syncing the containing directory.

That applies to our local file. In this version of the lab the worker still has to publish the report to object storage. The storage service's acknowledgement and any subsequent download are separate events. The national report can be complete on disk and still be completely unavailable to Alex.

#### What I would ask the Linux sensor team

I'd hand the analyst the three request records with the results covered. Can the available telemetry account for the short write? If the answer is no, I'd like to know exactly which part of the evidence we have.

| Source | What I would check |
| --- | --- |
| Worker records | Process instance, ring instance, request ID, job, file identity, offset, length and result |
| Kernel tracing | Which events and fields this kernel exposes, which were collected and whether the recording lost events |
| Linux Audit | Applicable audit policy, time window and changes in the lost-record counter |
| File and storage records | Final size, expected content digest, publication result and the exact object version |
| SIEM | Whether the parser preserved signed results and 64-bit request IDs without rounding |

On a Linux host I'd start with the kernel's [event format descriptions](https://docs.kernel.org/trace/events.html) and the [Linux Audit documentation](https://man7.org/linux/man-pages/man8/auditctl.8.html). Linux Audit has a dedicated `io_uring` filter list. Its `backlog` is a queue depth at the time of observation. Its `lost` counter records losses. An empty queue at 11:00 doesn't settle what happened at 10:14. I'd compare readings either side of the exercise and check for a restart or counter reset.

For our synthetic records I'd join on **worker instance, ring instance and request ID**, then associate each request with the job in the worker's own records. The kernel simply echoes `user_data`. The application decides whether the value is unique. If a collector lacks those fields, I'd describe the coarser observation it actually supports.

My favourite parser test here costs three lines of fixture data. These are synthetic worker records in JSON Lines format. The worker has already joined each CQE to the original request. I've kept the request IDs as strings so a JSON consumer doesn't round a large integer.

```json
{"request":"81","requested":4096,"res":4096}
{"request":"82","requested":4096,"res":1536}
{"request":"83","requested":4096,"res":-5}
```

Save the three lines above as `writes.jsonl`. The expected result is one full write, one short write, one error and **5,632 bytes** accounted for. If the last row suddenly reports 4,294,967,291 bytes, someone interpreted a signed 32-bit result as unsigned. Congratulations, you've just found the fastest disk in the building.

Here's the small Python check I'd put next to that fixture. It reads the three records back from a JSON Lines export of the indexed events. I care about the values that made it out of the pipeline.

```python
import json
from pathlib import Path

rows = [json.loads(line) for line in Path("writes.jsonl").read_text().splitlines()]
expected = {"81": (4096, 4096), "82": (4096, 1536), "83": (4096, -5)}
actual = {row["request"]: (row["requested"], row["res"]) for row in rows}

assert len(rows) == len(expected), "Missing or duplicate event"
assert actual == expected, "Request ID, length or signed result changed"
assert sum(max(0, row["res"]) for row in rows) == 5632
```

These three input records exercise the parser. To check the entire collection path I'd also need an independently observed file operation, the raw event recorded on the test host and the matching indexed record. I keep those two tests separate because a fixture can pass on a laptop with no endpoint sensor installed.

<pre class="mermaid">
flowchart TD
    A{"Raw event?"} -->|No| B["Check collection"]
    A -->|Yes| C{"Fields intact?"}
    C -->|No| D["Check parser"]
    C -->|Yes| E{"Alert?"}
    E -->|No| F["Check rule"]
    E -->|Yes| G["Save evidence"]
</pre>

I'd only ask that last question for a test with an agreed alert condition. A perfectly ordinary file write is an excellent control case.

### DLLs and Pool Party on Windows

On the Windows side I'd separate two questions that often land in the same paragraph of an incident report. **Which DLL did this process load? What work did the process perform?**

For the first one, [Sysmon Event ID 7](https://learn.microsoft.com/en-us/sysinternals/downloads/sysmon) can give us the process, the loaded image, hashes and signature information when image-load logging is enabled. I'd compare that record with the approved installation from the Teams example. A module name on its own wouldn't be enough for me to call the whole installation malicious.

**Pool Party** is the name given to a family of process injection techniques involving [Windows thread pools](https://learn.microsoft.com/en-us/windows/win32/procthread/thread-pools). A thread pool is ordinary Windows infrastructure. Applications use worker threads to handle callbacks, timers and asynchronous work. Plenty of perfectly innocent software would have a very bad day if we treated every thread pool as an incident.

A work item describes something the pool should run. A worker thread is the thread that happens to run the callback. A worker can service several callbacks over its lifetime. A thread start timestamp and a callback start timestamp therefore have different meanings.

Here's a synthetic example of what I'd put on the screen during a review. I've shortened the process GUIDs for readability.

| UTC | Source | PID | Process GUID | Observation |
| --- | --- | ---: | --- | --- |
| 09:00:00 | Sysmon 1 | 4120 | A | The approved updater starts. |
| 09:00:02 | Sysmon 7 | 4120 | A | The updater loads a signed DLL. |
| 09:00:10 | Sysmon 5 | 4120 | A | The updater exits. |
| 10:13:58 | Sysmon 1 | 4120 | B | Another process gets the same PID. |
| 10:14:01 | EDR | 4120 | Unknown | The sensor raises a thread pool alert. |

A join on PID alone would put the updater's DLL in the alert. It belonged to a process that exited over an hour earlier. Within Sysmon I'd group the events by machine and `ProcessGuid`. Across products I'd use the device, PID, creation time and process lifetime to find the corresponding EDR process entity. The GUIDs two products generate needn't be interchangeable.

That leaves B as a candidate. The [Pool Party alert](https://www.fortiguard.com/threat-signal-report/5357/fortiedr-coverage-poolparty-code-injection-technique-1) still needs its own evidence. I'd check the sensor's process attribution and the surrounding activity. If the alert time is the time of detection, I'd first retrieve the time of the underlying behaviour. We've already seen what twenty-two seconds of ingestion delay can do to a timeline.

#### A join that refuses to guess

Here's the SQL I use for the toy data. The `processes` table has a row per observed process lifetime. The `events` table has an event ID, a device, a PID and the time of the underlying activity. All times are integer seconds relative to 10:14:00 UTC. In this example we later observe B exiting at 10:14:20.

```sql
SELECT e.eid, COUNT(p.guid) AS candidates,
       CASE WHEN COUNT(p.guid) = 1 THEN MIN(p.guid) END AS matched
FROM events AS e
LEFT JOIN processes AS p
  ON p.device = e.device AND p.pid = e.pid
 AND p.started <= e.at_s AND e.at_s < p.stopped
GROUP BY e.eid ORDER BY e.eid
```

The [left join](https://www.sqlite.org/lang_select.html) keeps the difficult records. If I put the time predicates in a `WHERE` clause instead, I'd filter out the rows where the join found nothing. That's usually the part of the timeline I most want to see.

The updater's load matches A. The 10:14:01 observation matches B. An artificial observation exactly at A's recorded exit gets zero candidates because the test interval excludes its right endpoint. With coarse timestamps I'd mark that boundary for review. In the last test I deliberately add a conflicting record spanning the alert. The query returns two candidates and a null match. `MIN` only gets to supply the answer when the count is exactly one.

The example assumes complete start and stop records. If an exit is missing, I'd carry that uncertainty into the result. Automatically extending the interval to the end of time gives a long-dead updater a remarkably successful second career.

#### Reading the ETW record behind the alert

With [Event Tracing for Windows](https://learn.microsoft.com/en-us/windows/win32/etw/about-event-tracing), a provider writes events into a trace session. A consumer reads the events from a live session or a trace file. When the analyst and the dashboard disagree I'd like to know which record the consumer decoded.

For a manifest-based event I start with the provider's decoding GUID, event ID and version. The [event descriptor](https://learn.microsoft.com/en-us/windows/win32/api/evntprov/ns-evntprov-event_descriptor) carries the ID and version. A parser that understands version 1 might read the wrong field from version 2. TraceLogging is a different case. Its events carry metadata and the event name matters. The numeric ID alone is often zero.

<pre class="mermaid">
flowchart TD
    P["ETW provider"] --> S["Trace session"]
    S --> T["Trace file"]
    S --> C["Live consumer"]
    T --> R["Offline decode"]
    C --> I["Indexed event"]
    R --> V["Compare fields"]
    I --> V
</pre>

For example, suppose the [session statistics](https://learn.microsoft.com/en-us/windows/win32/api/evntrace/ns-evntrace-event_trace_properties) show these readings before and after the same uninterrupted test.

| Counter | Before | After | Change |
| --- | ---: | ---: | ---: |
| `EventsLost` | 12 | 15 | 3 events |
| `LogBuffersLost` | 0 | 0 | 0 buffers |
| `RealTimeBuffersLost` | 2 | 3 | 1 buffer |

Please don't put *“four events lost”* in the report. One of those units is a buffer. Its contents could cover several events. The counters also won't tell us whether any of the missing records belonged to process B.

If the raw trace contains the event and the indexed copy has the wrong field, I can hand the parser maintainer a reproducible case. If both are missing and the loss counters moved, I'd record a collection issue and leave the verdict on that particular alert open.

### What I'd Actually Put in the Test Matrix

The BOF catalogue, the platform research and the [Evasion Profile Builder](https://github.com/BenjiTrapp/RaccoonsDen/blob/main/docs/C2_DEMO.md#evasion-profile-builder) all make it very easy to end up with a long list of names. I prefer giving each claim a row that somebody can challenge.

| Review | A useful result | What I'd leave open |
| --- | --- | --- |
| BusyBOF | An identified module returned the expected lab result on a named build. | What happens on another OS or CPU architecture? |
| io_uring | The worker accounts for 4,096 bytes across two writes and 512 on a separate file. | Can we still attribute the result with multiple jobs in flight? |
| DLL inventory | The analyst identified the exact module and the process that loaded it. | Was that load expected for this software release? |
| Pool Party | The analyst linked an alert to a particular process and reviewed the supporting events. | Does the evidence support the vendor's technique label? |

Those are examples of what I'd accept as evidence in a review. For actual build and runtime coverage I'd go back to the [verification record for the project](https://github.com/BenjiTrapp/RaccoonsDen/blob/main/docs/wiki/Verification-Status.md). I'd rather have one row I can defend in the debrief than thirty green ticks I can't explain.

## What Would the Blue Team See?

Back to the screen capture test we skipped on Friday. Let's give it its own slot on Monday. We use a disposable lab desktop with a profoundly boring text file on it. Nobody needs a screenshot of my inbox in their evidence folder.

The repository includes [Sigma rules](https://github.com/BenjiTrapp/RaccoonsDen/tree/main/detection/sigma) for event data and [YARA rules](https://github.com/BenjiTrapp/RaccoonsDen/tree/main/detection/yara) for matching content. I can get a YARA hit on a file sitting on my desk while the SOC hasn't received a single event from the machine that produced it.

For the event side, I'd take the [screen and webcam capture rule](https://github.com/BenjiTrapp/RaccoonsDen/blob/main/detection/sigma/screen_webcam_capture.yml) into the debrief. I'd like to see the raw event, the version the SIEM stored and the alert the analyst actually received.

Here's another fictional example of what that review might turn up.

| Evidence | First run | Repeat run |
| --- | --- | --- |
| Controller audit | Activity recorded | Activity recorded |
| Lab desktop | Capture confirmed | Capture confirmed |
| Local event | Field used by the rule is present | Same field is present |
| SIEM event | Parser dropped the field | Field is searchable |
| Alert queue | No matching alert in the review window | Analyst confirms a matching alert |

For the repeat we change only the parser mapping. Same lab image, same activity, same rule version. I'd keep the two raw events and the two indexed events alongside the alert ID. That gives whoever maintains the parser a useful regression test the next time somebody upgrades the log shipper.

Then I'd open the perfectly legitimate screenshot utility our support colleagues use all day and check what happens. If the SOC now gets a ticket every time somebody writes a knowledge base article, we've still got some work to do.

### BlueCheck and VersionChecker

Two other views in the console save me from writing a particularly useless sentence in the report. *“We tested the latest version.”* Brilliant. The latest version of what, exactly?

**BlueCheck** keeps track of artifact hashes and detection results for the engagement. If the team has several builds with the same filename, I want to be able to tie the verdict to the exact file we reviewed. I'd keep the alert ID from the SOC alongside it. A verdict on a file and an alert delivered to an analyst answer different questions.

**VersionChecker** deals with the software we're assessing, including product lifecycle and vulnerability information. If the application team updated B between the original test and the retest, I'd record both versions and the dates we observed them. Six months later I should still be able to tell you what we tested without having to reconstruct somebody's patch weekend from a chat history.

<a href="/images/raccoons-den/versionchecker.png"><img loading="lazy" src="/images/raccoons-den/versionchecker.png" alt="VersionChecker showing the software under review"></a>

### Where My Other Raccoons Fit In

I'd use the [Transportable Detonation Chamber](/transportable-detonation-chamber-lab/) to look at the endpoint side in isolation. Having the process, Sysmon and kernel telemetry for a single run in front of me makes it a lot easier to decide which observation is worth chasing in the SIEM.

For the part that starts when the analyst picks up the alert, I'd take the decision back to [RaccoonIR](/RaccoonIR/). Who is allowed to isolate the workstation? What happens if it belongs to somebody running a critical service? Who checks whether isolation worked?

That last question is how I'd get the check between C and B into the response playbook. It started life as a way to settle an argument about two screenshots.

## How I Ended Up Writing a LaTeX Editor

Let's say I've already written *“The Blue Team isolated host C within three seconds.”* Then the endpoint logs arrive.

I want to change that sentence, add the policy event to the timeline and update the figure in the report. I'd also quite like to keep the last two hours of work my colleague put into the executive summary.

[![A sample PDF page from the reporting engine](/images/raccoons-den/report-pdf.png)](/images/raccoons-den/report-pdf.png)

### Two People Editing the Same Chapter

The report editor keeps a replica of the file open on the Controller and exchanges edits with the browsers over WebSockets. The bit that deals with concurrent typing is a [replicated growable array](https://www.cs.ox.ac.uk/people/hongseok.yang/paper/podc16-full.pdf#page=5) (RGA).

<a href="/images/raccoons-den/report-writer.png"><img loading="lazy" src="/images/raccoons-den/report-writer.png" alt="LaTeX source, PDF preview and build log in the report editor"></a>

Suppose we both put the cursor after the same character. I insert a word and my colleague inserts a reference to a figure. If all we send each other is *“insert this at position 42”*, position 42 is going to mean something different as soon as the first edit lands.

With the RGA, a character has an identifier and a reference to its predecessor. When two insertions share a predecessor, their identifiers give the replicas a consistent way to order them. The Controller also keeps a log of edits. When my laptop goes to sleep and the browser reconnects, it can ask for the changes it missed.

The position in the log tells my browser **where to resume reading**. The character identifiers tell it **where the text belongs**. I rather like that distinction.

<pre class="mermaid">
sequenceDiagram
    participant A as Editor A
    participant C as Controller
    participant B as Editor B
    C-->>B: Last seen operation 40
    A->>C: Add figure reference
    C-->>A: Stored as 41
    B->>C: Reconnect after 40
    C-->>B: Replay 41
    B->>C: Submit offline edit
    C-->>A: Forward edit 42
</pre>

In this sketch 41 and 42 are positions in the document's operation log. Suppose both insertions refer to the same predecessor. If one browser sorts siblings by arrival time and the other applies its local edit first, the text can diverge. A useful regression test feeds both replicas the same edits in opposite orders, replays a duplicate and compares the resulting text. Then I'd reopen the saved chapter and compare it with the version passed to the PDF renderer.

Of course, we can now both have exactly the same beautifully synchronised, factually incorrect sentence on our screens.

### The Freshness of a PDF

The report generator refreshes the LaTeX tables and figures it owns from the engagement records. It leaves the chapters we wrote alone. That's great until you realise that a corrected figure on page 17 can happily coexist with an outdated conclusion on page two.

There's another opportunity to get this wrong. I can fix both pages in the source and still send you yesterday's PDF. The project keeps a hash of the source used for the stored build, so the preview can tell me when it's out of date.

Here's the paragraph I'd actually want in the finished report.

> At 10:14:00 UTC the analyst requested isolation of workstation C. The endpoint recorded policy application eight seconds later. At 10:14:10 the policy blocked a new connection from C to service B. We tested new connections to B at five-second intervals. Existing connections were outside the scope of this test.

For the export I'd add a separate finding. Otherwise the reader has to work out how a file appeared two seconds after the block.

> B accepted the export before isolation. The worker finished writing the file at 10:14:12 UTC under its own identity. The available records establish file creation. Whether anyone downloaded the report remains open.

If the customer also wants the LaTeX sources, I'd review that archive separately. Deleting a screenshot from a chapter doesn't necessarily remove the image from the project. I've now got two deliverables to check. So much for saving time by automating the reporting.

## What I Would Test Again

I'd repeat the exercise with one small change. This time both operators would record their own view before and after the isolation request. I'd keep the endpoint policy history and the independent connectivity checks exactly as they were.

Suppose C stays on my colleague's map even after the policy blocks new connections to B. I'd ask which peer still sees C and when it last heard from it. A perfectly healthy connection between A and C would explain quite a lot.

And if my colleague never saw C to begin with, we can finally close the ticket about the broken refresh button.

For Alex's report I'd ask the application team to repeat the access review once the migration group is out of the picture. I'd want the result for a fresh sign-in, the result for the session that was already open and a decision on what to do with pending exports. Three lines on the ticket should do it this time.

I'd also keep the original service desk ticket next to the two network maps, with the Teams conversation identified and the reporting time recorded. The most useful piece of evidence in that whole tabletop exercise was a sentence about what happened when somebody closed a browser tab. Good luck finding that in a process tree.

### The Answer I'd Give the Customer

The service authorised the export while Alex still had a valid path to the role. The endpoint applied isolation eight seconds after the request. The worker finished a job it already owned. We can account for the file being written. We'd still need a separate access record to say that anyone downloaded it.

Ten months ago I wanted to see how far I could get without a team server. Somewhere along the way I ended up with two operators, three lab machines, a debate about eight seconds and a collaborative LaTeX editor.

I think I've answered the question about the German overengineering.

And the first thing I'd change in the next exercise? Take a screenshot on **both** machines before anybody touches that bloody refresh button.

## Five Checks You Can Run Offline

The examples above use synthetic records. I put five of them together in a single script. Save the code below as `raccoons_den_lab.py` and run it with Python 3.10 or later. It uses the standard library and SQLite. The only database it writes is a disposable one in a temporary directory.

<details markdown="1">
<summary>Show the full Python script for all five checks</summary>

```python
"""Offline examples for Raccoon's Den. Run with Python 3.10+ and SQLite.
All inputs are synthetic. No network, agent, elevated access or live logs.
The WAL experiment uses a disposable database in a temporary directory.
"""
from __future__ import annotations

import json
import sqlite3
import struct
import tempfile
from contextlib import closing
from pathlib import Path


def check(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


# Synthetic little-endian fixture, standard 16-byte completions only.
CQE = struct.Struct("<QiI")


def decode_cqe(record: bytes) -> tuple[int, int, int]:
    if len(record) != CQE.size:
        raise ValueError("Expected one standard 16-byte CQE")
    return CQE.unpack(record)


def cqe_demo() -> None:
    raw = bytes.fromhex("47 00 00 00 00 00 00 00 00 06 00 00 00 00 00 00")
    check(decode_cqe(raw) == (71, 1536, 0), "Incorrect field layout")
    check(decode_cqe(CQE.pack(83, -5, 0))[1] == -5, "Result lost its sign")
    for invalid in [raw[:-1], raw + raw]:
        try:
            decode_cqe(invalid)
        except ValueError:
            continue
        raise AssertionError("Unexpected record size accepted")
    first = 2**53
    second = first + 1
    check(float(first) == float(second), "Expected binary64 rounding")
    as_text = [str(first), str(second)]
    check(json.loads(json.dumps(as_text)) == as_text, "ID mismatch")
    print("CQE       ", decode_cqe(raw), "signed error -5, distinct text IDs", *as_text)


def gaps(start: int, stop: int, writes: list[tuple[int, int]]) -> list[tuple[int, int]]:
    """Return uncovered half-open ranges. Input pairs are (offset, bytes written).

    Use one file version. This deliberately excludes truncation, sparse output
    and overwrites whose contents need to be verified separately.
    """
    if start < 0 or stop < start:
        raise ValueError("Invalid target interval")
    cursor = start
    missing = []
    for offset, count in sorted(writes):
        if offset < 0 or count < 0:
            raise ValueError("Use successful byte counts only")
        left, right = max(start, offset), min(stop, offset + count)
        if left >= right:
            continue
        if left > cursor:
            missing.append((cursor, left))
        cursor = max(cursor, right)
    if cursor < stop:
        missing.append((cursor, stop))
    return missing


def ranges_demo() -> None:
    correct = [(8192, 1536), (9728, 2560)]
    overlap = [(8192, 1536), (9216, 2560)]
    for writes in [correct, overlap]:
        check(sum(n for _, n in writes) == 4096, "Wrong total")
    check(gaps(8192, 12288, correct[::-1]) == [], "Ordering affected coverage")
    missing = gaps(8192, 12288, overlap)
    check(missing == [(11776, 12288)], "Wrong missing interval")
    check(gaps(0, 5, [(0, 2), (0, 2), (4, 1)]) == [(2, 4)], "Duplicate counted")
    check(gaps(0, 5, []) == [(0, 5)], "Empty input")
    print("Ranges     4096 bytes reported twice, uncovered in second case", missing)


def snapshot_demo() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "notes.sqlite"
        with closing(sqlite3.connect(path, isolation_level=None)) as writer, \
                closing(sqlite3.connect(path, isolation_level=None)) as reader:
            writer.execute("PRAGMA page_size=4096")
            mode = writer.execute("PRAGMA journal_mode=WAL").fetchone()[0]
            check(mode == "wal", "WAL requires local filesystem support")
            writer.execute("PRAGMA wal_autocheckpoint=0")
            writer.execute("CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT)")
            writer.execute("INSERT INTO notes VALUES(1, 'draft')")
            writer.execute("PRAGMA wal_checkpoint(TRUNCATE)")
            sql = "SELECT body FROM notes WHERE id=1"
            reader.execute("BEGIN")
            original = reader.execute(sql).fetchone()[0]
            writer.execute("UPDATE notes SET body='reviewed' WHERE id=1")
            committed = writer.execute(sql).fetchone()[0]
            snapshot = reader.execute(sql).fetchone()[0]
            wal_bytes = Path(str(path) + "-wal").stat().st_size
            reader.execute("COMMIT")
            refreshed = reader.execute(sql).fetchone()[0]
            values = (original, committed, snapshot, refreshed)
            check(values == ("draft", "reviewed", "draft", "reviewed"), "Unexpected snapshot")
            check(wal_bytes >= 32 + 24 + 4096, "No full WAL frame")
            if wal_bytes == 4152:
                wal = Path(str(path) + "-wal").read_bytes()
                check(struct.unpack_from(">I", wal, 36)[0] > 0, "Missing commit frame")
            print("SQLite    ", sqlite3.sqlite_version, values, "WAL bytes", wal_bytes)


# Synthetic UTC seconds relative to 10:14:00 on the same day.
MATCH_SQL = """
SELECT e.eid, COUNT(p.guid) AS candidates,
       CASE WHEN COUNT(p.guid) = 1 THEN MIN(p.guid) END AS matched
FROM events AS e
LEFT JOIN processes AS p
  ON p.device = e.device AND p.pid = e.pid
 AND p.started <= e.at_s AND e.at_s < p.stopped
GROUP BY e.eid ORDER BY e.eid
"""


def process_demo() -> None:
    with closing(sqlite3.connect(":memory:")) as db:
        db.executescript("""
        CREATE TABLE processes(device TEXT, pid INTEGER, guid TEXT PRIMARY KEY,
                               started INTEGER NOT NULL, stopped INTEGER NOT NULL);
        CREATE TABLE events(eid TEXT PRIMARY KEY, device TEXT, pid INTEGER, at_s INTEGER);
        INSERT INTO processes VALUES ('C',4120,'A',-4440,-4430), ('C',4120,'B',-2,20),
                                     ('D',4120,'X',-2,20);
        INSERT INTO events VALUES ('alert','C',4120,1), ('exit','C',4120,-4430),
                                  ('load','C',4120,-4438);
        """)
        result = db.execute(MATCH_SQL).fetchall()
        check(result == [("alert", 1, "B"), ("exit", 0, None), ("load", 1, "A")],
              "Lifetime or device mismatch")
        db.execute("INSERT INTO processes VALUES ('C',4120,'conflict',0,3)")
        ambiguous = db.execute(MATCH_SQL).fetchone()
        check(ambiguous == ("alert", 2, None), "Ambiguous match silently accepted")
        print("Processes ", result, "with conflicting data", ambiguous)


def timing_demo() -> None:
    # Times in milliseconds since 10:14:00. Clock-error bounds are hypothetical.
    last_success = (6000 - 200, 6000 + 200)
    first_block = (10000 - 200, 10000 + 200)
    policy = (8000 - 200, 8000 + 200)
    request = (0 - 300, 0 + 300)
    latency = policy[0] - request[1], policy[1] - request[0]
    check(latency == (7500, 8500), "Error bounds")
    print("Timing     policy latency", latency, "ms, possible transition",
          (last_success[0], first_block[1]), "ms (left endpoint excluded)")


if __name__ == "__main__":
    for demo in (cqe_demo, ranges_demo, snapshot_demo, process_demo, timing_demo):
        demo()
    print("All five offline checks passed.")
```

</details>

```bash
python3 raccoons_den_lab.py
```

| Check | Change one thing | Expected result |
| --- | --- | --- |
| Completion layout | Give the 16-byte decoder a 32-byte record | Reject the input |
| File coverage | Move the second write back by 512 bytes | Report a 512-byte gap |
| SQLite snapshot | Read again after the other connection commits | Old value until the reader renews its snapshot |
| Process attribution | Insert a second matching lifetime | Return two candidates and leave the match empty |
| Timing | Include the two clock uncertainties | Bound the policy delay between 7.5 and 8.5 seconds |

The helper lets you check the examples without installing the framework. For the actual assessment I'd still want build-specific evidence and the original records from the agreed lab systems.

## Further Reading

### Technical References

- [Linux io_uring interface and memory ordering](https://man7.org/linux/man-pages/man7/io_uring.7.html) and [liburing write completions](https://man7.org/linux/man-pages/man3/io_uring_prep_write.3.html) for the ring walkthrough.
- [Linux write semantics](https://man7.org/linux/man-pages/man2/write.2.html) and [fsync durability](https://man7.org/linux/man-pages/man2/fsync.2.html) for the distinction between writing bytes and persisting them.
- [Kernel event tracing](https://docs.kernel.org/trace/events.html) and [Linux Audit](https://man7.org/linux/man-pages/man8/auditctl.8.html) for sensor validation.
- [Microsoft Sysmon](https://learn.microsoft.com/en-us/sysinternals/downloads/sysmon) and [Windows thread pools](https://learn.microsoft.com/en-us/windows/win32/procthread/thread-pools) for process identity and callback execution.
- [HTTP 202](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.3.3), [W3C Trace Context](https://www.w3.org/TR/trace-context/) and [Kubernetes auditing](https://kubernetes.io/docs/tasks/debug/debug-cluster/audit/) for following the export across services.
- [Microsoft Purview activities](https://learn.microsoft.com/en-us/purview/audit-log-activities) and [Microsoft Entra session revocation](https://learn.microsoft.com/en-us/entra/identity/users/users-revoke-access) for the identity review.

### Project and Lab

- [Raccoon's Den on GitHub](https://github.com/BenjiTrapp/RaccoonsDen)
- [Illustrated tour of the operator console](https://github.com/BenjiTrapp/RaccoonsDen/blob/main/docs/C2_DEMO.md)
- [What has actually been tested](https://github.com/BenjiTrapp/RaccoonsDen/blob/main/docs/wiki/Verification-Status.md)
- [Transportable Detonation Chamber - Malware Detonation Lab in a Box](/transportable-detonation-chamber-lab/)
