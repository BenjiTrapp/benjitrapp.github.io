---
layout: post
title: "Raccoon's Den - Building a Peer-to-Peer C2 Without a Team Server"
---

<img width="200" align="left" src="/images/raccoons-den/racc_logo.png" alt="Raccoon's Den logo"> I can see three machines. My colleague can see two. Same Red Team exercise, same room, two browser refreshes each. The really annoying bit? Both maps might be right. That's one of the more interesting problems I got myself into when I started building [Raccoon's Den](https://github.com/BenjiTrapp/RaccoonsDen), a peer-to-peer command and control (C2) framework written in Go and Rust.

About ten months ago I asked myself how much of a team server I could get rid of. Somewhere along the way I ended up writing a collaborative LaTeX editor. I'll leave it up to you to decide at which point the German overengineering kicked in.

<br clear="all">

> Raccoon's Den is for authorized adversary simulation. Use it in your own lab or with written permission and agreed rules of engagement.

<video controls playsinline preload="none" width="100%" poster="/images/raccoons-den/purple-team-c2-poster.jpg" aria-label="Purple Team C2 Framework">
  <source src="/images/raccoons-den/purple-team-c2.mp4" type="video/mp4">
  <track kind="captions" src="/images/raccoons-den/purple-team-c2.vtt" srclang="en" label="English">
</video>

*[Purple Team C2 Framework](/images/raccoons-den/purple-team-c2.mp4) · 1:36 · At 1:06 the two teams compare the operator log with the ATT&CK matrix.*

- [Where Did the Team Server Go?](#where-did-the-team-server-go)
- [The German Part of the Go and Rust Story](#the-german-part-of-the-go-and-rust-story)
- [Two Operators, Two Maps](#two-operators-two-maps)
- [What the Team Actually Shares](#what-the-team-actually-shares)
- [From Threat Intel to a Finding](#from-threat-intel-to-a-finding)
- [AD Breaker and the Temporary Group](#ad-breaker-and-the-temporary-group)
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
  - [DLLs and Pool Party on Windows](#dlls-and-pool-party-on-windows)
- [What Would the Blue Team See?](#what-would-the-blue-team-see)
- [How I Ended Up Writing a LaTeX Editor](#how-i-ended-up-writing-a-latex-editor)
- [What I Would Test Again](#what-i-would-test-again)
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

### A Map Is a View From Somewhere

The Go implementation of Rascal uses **libp2p**. It supports direct streams between peers as well as **GossipSub** for messages published to a group. There's an experimental transport called **Ratatoskr** that uses the **Yggdrasil** network as an overlay.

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

The following timeline is fictional. We'll assume synchronised clocks and use UTC event times throughout. The screenshots, endpoint records and policy events are separate sources we've brought together for the debrief.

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

## From Threat Intel to a Finding

If you only looked at the network map, you'd probably wonder what on earth an Active Directory browser, a set of threat intelligence feeds and a LaTeX compiler are doing in a C2 framework. Fair enough.

Let's rewind a bit. How did we end up testing a connection between C and B in the first place? Suppose the customer wants to know whether the SOC can contain a compromised workstation before it can affect a particular business service. Someone hands me a threat report, someone else hands me a network diagram and the owner of the business service tells me the diagram is about two years out of date.

I can work with that.

### Picking the Part Worth Testing

I'd start with the threat report and the assumptions we're making about the environment. The intel feeds and recon views help collect the background. **AD Breaker** lets me look at directory objects, permissions and trust relationships. [RaccoonRoute](/raccoon-route-pivoting/) gives me a place to draw the network relationships we want to discuss with the infrastructure team.

<a href="/images/raccoons-den/planner.png"><img loading="lazy" src="/images/raccoons-den/planner.png" alt="Exercise planner showing the scope, phases and rules of engagement"></a>

There's a useful conversation to be had when the diagram says two systems are separated and the service owner says *“Oh, that changed when we moved the application.”* I'd much rather have that conversation on Monday morning than halfway through the debrief on Friday.

For our little exercise, C is the workstation and B stands in for the service. We're assuming that C is already compromised. That decision saves us quite a bit of work and costs us a claim we might otherwise be tempted to make. We've learned absolutely nothing about how well the organisation would have detected initial access.

If we want to assess initial access as well, I'd give it a separate objective and agree with the customer on what a successful detection would look like.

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

So, can Alex export the report?

We still need the application team. Some applications resolve nested membership, some consume a list of groups from the identity provider and some maintain a local copy of their roles. The directory can tell us where to look. The application has the record of the authorisation decision.

In our example, the owner confirms that B honours nested membership and finds an export request accepted under Alex's account that morning. We'll come back to that request in a minute. The February ticket was completed correctly. It asked for removal from one group. The business requirement was to remove the ability to export reports across all stores.

I'd put that last sentence into the acceptance criteria for the next offboarding ticket. Otherwise we can fix Alex's membership today and have exactly the same conversation with the next person who leaves the project.

### What About the Rest of the Domain?

The **Posture** view is where I'd take a step back from Alex. A domain policy finding, a trust relationship and a certificate services configuration each need somebody who can explain why they're there. I'd record the affected object, the intended policy, the observed setting and the person who can confirm whether the exception still applies.

<a href="/images/raccoons-den/ad-breaker-posture.png"><img loading="lazy" src="/images/raccoons-den/ad-breaker-posture.png" alt="AD Breaker showing domain policy checks and observed values"></a>

For a finding involving a certificate template, for instance, the PKI team may have a perfectly good reason for keeping it around. The decommissioning plan for the last application that needs it would be a rather useful attachment to the finding. A screenshot of a red row is going to age badly.

## Pretext, Login Clone, BitB and ClickFix

While the application team pulls the logs for Alex's request, let's go back to a question we skipped. How did we end up with a compromised workstation in the first place? I'd give the service desk a separate tabletop exercise for that one.

Imagine they get the following ticket from the person sitting in front of C.

> I got a message from IT. There was a second window asking me to sign in. I closed the tab and the window disappeared as well. I've still got the message. Do you want it?

Yes, please. And whoever wrote that ticket has just done us a massive favour by including the bit about closing the tab.

I'd use the designers in Raccoon's Den to walk through different versions of that conversation as part of an [initial access exercise](https://github.com/BenjiTrapp/RaccoonsDen/blob/main/docs/C2_DEMO.md#initial-access). For this tabletop exercise the company, accounts and screenshots are fictional. Nobody has to enter a password or run anything.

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

### The Custom Teams C2 Channel

Now give the same ticket to the network team. They can see traffic to Microsoft services from C. Alex has been in a Teams meeting for the last forty minutes. So have I. At this point we've established that we both work in IT.

The **custom Teams C2 channel** is a separate communication option in Raccoon's Den. The defensive question is whether the incident team can attribute a particular exchange to the software and identity responsible for it. A destination shared by half the company makes a pretty poor incident description.

I'd ask three colleagues to bring one record each to the debrief.

- The endpoint analyst brings the process and account associated with the connection on C.
- The Microsoft 365 admin brings the corresponding tenant activity, including the app or user identity where available.
- The exercise lead brings the Controller's time-stamped record of what the lab was doing.

Sometimes the most useful result is discovering that all three teams use different clocks, one system records ingestion time and the other two people are looking at their browsers in different time zones. There is a reason I keep coming back to UTC.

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

In our lab the application team can tie the job reference to the worker log. The worker log contains the object name. The storage audit record has the same object name and the identity that wrote it. That's enough to follow one report across three systems without pretending that Alex's username will magically appear in every log.

I'd ask the developers for one small change in the next release. Please put the job reference in the support view as well. It'll save the next person on call from trying to distinguish twelve files called `monthly-report.csv` at three in the morning.

## The BOF Designer

Meanwhile, somewhere else in the same application, there's a C editor. I did warn you about the scope of this project.

A **Beacon Object File (BOF)** is a compiled object module that a compatible host can load and run inside its own process. If you're used to starting a little command line utility and finding it afterwards in a process tree, that last bit makes quite a difference.

The [BOF Designer](https://github.com/BenjiTrapp/RaccoonsDen/blob/main/docs/C2_DEMO.md#bof-designer) brings the template library, C source editor, code checks and compiler into the console. The distinction I care about most when reviewing a module is the one between the compiler telling me it finished and the operating system telling me what actually happened.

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

The nicest bit about the export example is that it also works on a much smaller scale. We had a request, a piece of work happening somewhere else and a result arriving later. Now give the same problem to the people looking at operating system telemetry.

### Linux and io_uring

[io_uring](https://man7.org/linux/man-pages/man7/io_uring.7.html) is a Linux interface for asynchronous I/O. The application submits work through a submission queue and receives results through a completion queue. Several requests can be outstanding at once and their completion order can differ from their submission order.

For a separate timing example, imagine our lab worker is writing two reports. The first is a monster covering every store in the country. The second contains a single row for the canteen. The canteen report finishes first.

| Observation | National report | Canteen report |
| --- | --- | --- |
| Application job | `stock-417` | `stock-418` |
| Worker starts writing | 10:14:01 | 10:14:02 |
| Completed | 10:14:12 | 10:14:03 |

If I pair the first submission with the first completion, my incident timeline says the national report took two seconds. It actually took eleven. I can already hear someone announcing a fairly impressive performance improvement.

These are made-up application timestamps. A job can involve many individual I/O operations. The kernel has no idea what a `stock-417` is. I'd ask the developers how they associate their job with its output and compare that with what the Linux sensor recorded for the worker. If all I have is a count of completed operations, I can't reconstruct the contents of a particular report from it.

### DLLs and Pool Party on Windows

On the Windows side I'd separate two questions that often land in the same paragraph of an incident report. **Which DLL did this process load? What work did the process perform?**

For the first one, [Sysmon Event ID 7](https://learn.microsoft.com/en-us/sysinternals/downloads/sysmon) can give us the process, the loaded image, hashes and signature information when image-load logging is enabled. I'd compare that record with the approved installation from the Teams example. A module name on its own wouldn't be enough for me to call the whole installation malicious.

**Pool Party** is the name given to a family of process injection techniques involving [Windows thread pools](https://learn.microsoft.com/en-us/windows/win32/procthread/thread-pools). A thread pool is ordinary Windows infrastructure. Applications use worker threads to handle callbacks, timers and asynchronous work. Plenty of perfectly innocent software would have a very bad day if we treated every thread pool as an incident.

That gives me a fairly specific question for the EDR team. When a product labels an alert *Pool Party*, can the analyst explain which process was involved, which behaviour the sensor attributed to it and what happened afterwards? I'd keep the [detection reference](https://www.fortiguard.com/threat-signal-report/5357/fortiedr-coverage-poolparty-code-injection-technique-1), the alert details and the supporting process timeline together.

A DLL load and a thread pool alert on the same laptop make a good reason to investigate. I'd want a link between the two before writing that one caused the other.

### What I'd Actually Put in the Test Matrix

The BOF catalogue, the platform research and the [Evasion Profile Builder](https://github.com/BenjiTrapp/RaccoonsDen/blob/main/docs/C2_DEMO.md#evasion-profile-builder) all make it very easy to end up with a long list of names. I prefer giving each claim a row that somebody can challenge.

| Review | A useful result | What I'd leave open |
| --- | --- | --- |
| BusyBOF | An identified module returned the expected lab result on a named build. | What happens on another OS or CPU architecture? |
| io_uring | The worker's records and the observed file activity agree for one job. | Can we still attribute the result with multiple jobs in flight? |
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

The report editor keeps a replica of the file open on the Controller and exchanges edits with the browsers over WebSockets. The bit that deals with concurrent typing is a **replicated growable array** (RGA).

<a href="/images/raccoons-den/report-writer.png"><img loading="lazy" src="/images/raccoons-den/report-writer.png" alt="LaTeX source, PDF preview and build log in the report editor"></a>

Suppose we both put the cursor after the same character. I insert a word and my colleague inserts a reference to a figure. If all we send each other is *“insert this at position 42”*, position 42 is going to mean something different as soon as the first edit lands.

With the RGA, a character has an identifier and a reference to its predecessor. When two insertions share a predecessor, their identifiers give the replicas a consistent way to order them. The Controller also keeps a log of edits. When my laptop goes to sleep and the browser reconnects, it can ask for the changes it missed.

The position in the log tells my browser **where to resume reading**. The character identifiers tell it **where the text belongs**. I rather like that distinction.

Of course, we can now both have exactly the same beautifully synchronised, factually incorrect sentence on our screens.

### The Freshness of a PDF

The report generator refreshes the LaTeX tables and figures it owns from the engagement records. It leaves the chapters we wrote alone. That's great until you realise that a corrected figure on page 17 can happily coexist with an outdated conclusion on page two.

There's another opportunity to get this wrong. I can fix both pages in the source and still send you yesterday's PDF. The project keeps a hash of the source used for the stored build, so the preview can tell me when it's out of date.

Here's the paragraph I'd actually want in the finished report.

> At 10:14:00 UTC the analyst requested isolation of workstation C. The endpoint recorded policy application eight seconds later. At 10:14:10 the policy blocked a new connection from C to service B. We tested new connections to B at five-second intervals. Existing connections were outside the scope of this test.

For the export I'd add a separate finding. Otherwise the reader has to work out how a file appeared two seconds after the block.

> B accepted the export before isolation. The worker completed it at 10:14:12 UTC using its own identity. The available records establish file creation. Whether anyone downloaded the report remains open.

If the customer also wants the LaTeX sources, I'd review that archive separately. Deleting a screenshot from a chapter doesn't necessarily remove the image from the project. I've now got two deliverables to check. So much for saving time by automating the reporting.

## What I Would Test Again

I'd repeat the exercise with one small change. This time both operators would record their own view before and after the isolation request. I'd keep the endpoint policy history and the independent connectivity checks exactly as they were.

Suppose C stays on my colleague's map even after the policy blocks new connections to B. I'd ask which peer still sees C and when it last heard from it. A perfectly healthy connection between A and C would explain quite a lot.

And if my colleague never saw C to begin with, we can finally close the ticket about the broken refresh button.

For Alex's report I'd ask the application team to repeat the access review once the migration group is out of the picture. I'd want the result for a fresh sign-in, the result for the session that was already open and a decision on what to do with pending exports. Three lines on the ticket should do it this time.

I'd also keep the original service desk ticket next to the two network maps, with the Teams conversation identified and the reporting time recorded. The most useful piece of evidence in that whole tabletop exercise was a sentence about what happened when somebody closed a browser tab. Good luck finding that in a process tree.

Ten months ago I wanted to see how far I could get without a team server. Somewhere along the way I ended up with two operators, three lab machines, a debate about eight seconds and a collaborative LaTeX editor.

I think I've answered the question about the German overengineering.

## Further Reading

- [Raccoon's Den on GitHub](https://github.com/BenjiTrapp/RaccoonsDen)
- [Illustrated tour of the operator console](https://github.com/BenjiTrapp/RaccoonsDen/blob/main/docs/C2_DEMO.md)
- [What has actually been tested](https://github.com/BenjiTrapp/RaccoonsDen/blob/main/docs/wiki/Verification-Status.md)
- [Transportable Detonation Chamber - Malware Detonation Lab in a Box](/transportable-detonation-chamber-lab/)
