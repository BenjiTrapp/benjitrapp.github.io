---
layout: default
# cspell:words GIAC ISTQB Trapp raccoonware MalDev endcapture overengineered
title: /whoami
permalink: /about/
excerpt: "I’m Benji. I investigate incidents, build security tools and write about what defenders can see."
linkedin: https://www.linkedin.com/in/benjamin-yves-trapp/
projects:
  - title: Transportable Detonation Chamber
    topic: Malware analysis
    image: chamber
    description: I ran one sample in a disposable Windows VM. Here’s what fifteen different views told me about it.
    post: /transportable-detonation-chamber-lab/
    repo: transportable-detonation-chamber
  - title: Raccoon’s Den
    topic: Red teaming
    image: den
    description: Two operators on the same exercise see different network maps. How can both be right?
    post: /raccoons-den/
    repo: RaccoonsDen
  - title: AWS CloudTrail
    topic: Threat hunting
    image: cloudtrail
    description: When I investigate an AWS account, these are the events and queries I start with.
    post: /aws-threat-hunting/
    repo: aws-threat-hunting
talks:
  - venue: OWASP Cologne
    year: 2025
    title: Ghosts in the Pipelines
    link: Slides
    url: /assets/OWASP_Stammtisch_42_Meet_the_Raccoons%20_Ghosts_in_the_pipelines.pdf
  - venue: Navigate
    year: 2025
    title: Security-Kompetenz im Team etablieren
    link: Video
    url: https://www.youtube.com/watch?v=k3h_UIYr-fg&t=842s
  - venue: heise devSec()
    year: 2024
    title: Die Macht zur Veränderung
    link: Slides
    url: /assets/HeiseDevSec2024.pdf
  - venue: Open Security Summit
    year: 2024
    title: A Call for Metrics
    link: Session
    url: https://open-security-summit.org/sessions/2024/mini-summits/jan/devsecops/call-for-metrics/
  - venue: AXA
    year: 2023
    title: AXA Doomsday Session
    link: Slides
    url: https://github.com/BenjiTrapp/aws-threat-hunting/blob/main/DEATHonAWS.pptx
certifications:
  - name: GRTP
    issuer: GIAC
    image: grtp.png
    url: https://www.credly.com/go/z5hD6s052K3vyTnQ2AdrRg
  - name: OSCP
    issuer: OffSec
    image: oscp.png
    url: /images/oscp.png
  - name: Full Advanced
    issuer: ISTQB
    image: ctal-full.png
    url: /images/ctal-full.png
  - name: Security Champion
    issuer: Fraunhofer
    image: fraunhofer_sec_champion.png
    url: /images/SecChampion_Fraunhofer.jpg
  - name: Red Teaming
    issuer: TryHackMe
    image: thm_redteaming.svg
    url: https://tryhackme-certificates.s3-eu-west-1.amazonaws.com/THM-EUHVAALVLK.pdf
  - name: DevSecOps
    issuer: TryHackMe
    image: devsecops.svg
    url: https://tryhackme-certificates.s3-eu-west-1.amazonaws.com/THM-DFQYZ659AE.pdf
  - name: Analyst
    issuer: Exeon
    image: exeon_analyst.png
    url: /images/exeon_analyst.pdf
  - name: Deployment Engineer
    issuer: Exeon
    image: exeon_deployment.png
    url: /images/exeon_deployment.pdf
---

<div class="benji-about" lang="en">
  <style>{% include_relative assets/about/about.css %}</style>
  {% capture external_icon %}<svg class="ext" aria-hidden="true" viewBox="0 0 16 16"><path d="M3 13 13 3M4 3h9v9"/></svg>{% endcapture %}
  <div class="profile">
    <div class="hero">
      <img class="art" src="{{ site.baseurl }}/assets/about/valley.webp" width="1536" height="707" fetchpriority="high" alt="A raccoon overlooking a moonlit mountain valley">
      <div class="intro post">
        <small>$ whoami</small>
        <h1>Hi, I'm Benji <span>👋</span></h1>
        <h2>From red team to blue team.</h2>
        <p>I'm a father, security researcher and former Red Team Operator. My journey through IT security has taken me from software engineering and DevSecOps through offensive security to my current role as a Senior Cyber Defense Expert.</p>
        <p>I have a habit of turning curiosity into GitHub repositories and simple ideas into ridiculously overengineered side projects.</p>
      </div>
    </div>
    <div class="story">
      <p>My playground includes Windows internals, malware research, reverse engineering, cloud security and detection engineering.</p>
      <p>Welcome to my digital Pensieve. A collection of experiments, research, lessons learned and occasionally questionable engineering decisions.</p>
      <div class="closing post">
        <strong>Stay curious. Automate everything.</strong>
        <div class="social">
          <a class="read-more" href="{{ site.baseurl }}/">Read the blog</a>
          <a href="https://github.com/BenjiTrapp">GitHub {{ external_icon }}</a>
          <a href="{{ page.linkedin }}">LinkedIn {{ external_icon }}</a>
        </div>
      </div>
    </div>
  </div>
  <div class="wrap">
    {% include raccoonware.html
       label="Security research blog"
       title="RaccoonWare"
       summary="I write about Red Teaming and MalDev, from experiments in my lab to the traces they leave behind."
       action="Visit RaccoonWare" %}
    <section class="lab">
      <div class="head">
        <div class="signature">
          <button type="button" aria-label="Pause animation">
            <img src="{{ site.baseurl }}/assets/about/benji.gif" alt="" width="44" height="45">
          </button>
          <h2>From the lab</h2>
        </div>
        <a href="{{ site.baseurl }}/">All posts →</a>
      </div>
      <div class="cards">
        {% for project in page.projects %}
        <article class="post card {{ project.image }}">
          <a class="thumbnail" href="{{ project.post | relative_url }}" tabindex="-1" aria-hidden="true">
            <img class="cover" src="{{ site.baseurl }}/assets/about/{{ project.image }}.webp" width="506" height="309" alt="">
          </a>
          <div class="txt">
            <small>{{ project.topic | escape }}</small>
            <h3>{{ project.title | escape }}</h3>
            <p>{{ project.description | escape }}</p>
            <div class="links">
              <a class="read read-more" href="{{ project.post | relative_url }}" aria-label="Read {{ project.title | escape }}">Read article</a>
              <a href="https://github.com/BenjiTrapp/{{ project.repo }}" aria-label="{{ project.title | escape }} on GitHub">GitHub {{ external_icon }}</a>
            </div>
          </div>
        </article>
        {% endfor %}
      </div>
    </section>
    <div class="duo">
      <section class="talks">
        <h2>On stage</h2>
        {% for talk in page.talks %}
        <a class="event" href="{{ talk.url | escape }}">
          <div>
            <small>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <rect x="9" y="2" width="6" height="13" rx="3"/>
                <path d="M5 11a7 7 0 0 0 14 0M12 18v4m-4 0h8"/>
              </svg>
              {{ talk.venue | escape }} &nbsp;/&nbsp; {{ talk.year }}
            </small>
            <b>{{ talk.title | escape }}</b>
          </div>
          <span>{{ talk.link }} {{ external_icon }}</span>
        </a>
        {% endfor %}
      </section>
      <section class="certs">
        <h2>Certifications</h2>
        <div class="grid">
          {% for cert in page.certifications %}
          <a class="badge" href="{{ cert.url | escape }}">
            <img src="{{ site.baseurl }}/images/{{ cert.image }}" alt="" loading="lazy" decoding="async">
            <b>{{ cert.name | escape }}</b>
            <span>{{ cert.issuer | escape }} {{ external_icon }}</span>
          </a>
          {% endfor %}
        </div>
      </section>
    </div>
    <div class="bottom">
      <section class="stack">
        <h2>Tech stack</h2>
        <p><strong>Code</strong><span>Go · Rust · Python · Java · Shell</span></p>
        <p><strong>Cloud</strong><span>AWS · Azure · Google Cloud</span></p>
        <p><strong>Infrastructure</strong><span>Kubernetes · Docker · Terraform · Linux</span></p>
        <p><strong>Telemetry</strong><span>Splunk · Elasticsearch · Prometheus</span></p>
      </section>
      <section class="extra">
        <div>
          <h2>Off the clock</h2>
          <a href="https://tryhackme.com/api/v2/badges/public-profile?userPublicId=6338558">TryHackMe {{ external_icon }}</a>
          <a href="https://www.hackthebox.com/profile/226686">Hack The Box {{ external_icon }} <span>Retired</span></a>
          <details>
            <summary>Random joke</summary>
            <p>Why did the raccoon check the logs? Someone had emptied the bin.</p>
          </details>
        </div>
        <img class="sleep" src="{{ site.baseurl }}/assets/about/sleeping-raccoon.webp" alt="" width="768" height="512" loading="lazy">
      </section>
    </div>
    <section class="contact">
      <h2>Let’s talk.</h2>
      <div>
        <a href="{{ page.linkedin }}">Find me on LinkedIn {{ external_icon }}</a>
        <a href="https://github.com/BenjiTrapp">GitHub {{ external_icon }}</a>
        <a href="#top" aria-label="Back to top">↑</a>
      </div>
    </section>
  </div>
  <script src="{{ site.baseurl }}/assets/about/signature.js" defer></script>
  <script src="{{ site.baseurl }}/assets/about/jokes.js" defer></script>
</div>
