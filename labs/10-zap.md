# Lab 10: OWASP ZAP

[← All labs](README.md) · Walkthrough: [section 10](../JUICE-SHOP-WALKTHROUGH.md#10-owasp-zap-automated-scan)

## Brief description

> 🧹 **Analogy:** A building inspector with a checklist who walks every corridor and tries every
> door handle, fast. They'll flag a lot, and some flags will be nothing. A person still has to look at
> each one and decide whether it's a real problem.

ZAP (Zed Attack Proxy) is an automated scanner that sits between your browser and the site, like Burp.
An automated scan runs three phases one after another: the **spider** crawls the site to map its
pages and endpoints, the **passive scan** flags issues in the traffic it sees (such as missing
headers and cookie flags) without sending attacks, and the **active scan** replays requests with
attack payloads to probe for injection, XSS and more. It covers a lot of ground fast, but it
guesses, so every High and Medium alert needs checking by hand before you report it.

## OWASP relevance

| Framework | Where it fits |
|---|---|
| WSTG | INFO-06 Identify Application Entry Points (the spider), CONF-02 Test Application Platform Configuration (passive checks) |
| Top 10 | A05 Security Misconfiguration (passive: missing headers, cookie flags); A03 Injection (active: injection and XSS probes) |
| STRIDE | Several at once: Tampering, Information disclosure, Spoofing |

## Tasks

Do these on the desktop, in ZAP.

### Task 1: run an automated scan

1. Open ZAP (it starts automatically, or run `zap`).
2. On the **Quick Start** tab, choose **Automated Scan**.
3. Enter `http://juice-shop:3000` and click **Attack**.
4. Read the findings on the **Alerts** tab, grouped by risk.

| Part | Meaning |
|---|---|
| **Quick Start** | ZAP's start page, with the common tasks in one place |
| **Automated Scan** | Runs the spider, passive scan and active scan against one URL, with no setup |
| `http://juice-shop:3000` | The local Juice Shop, as seen from inside the desktop |
| **Attack** | Starts the scan |
| **Alerts** tab | Every finding, grouped by risk. Click one to read ZAP's explanation, the evidence (the request and response) and its remediation |

**Expected result:** the Alerts tab fills with findings, grouped by risk.

**Explanation**

| Phase | What happens |
|---|---|
| Spider | Crawls the site to map its pages and endpoints |
| Passive scan | Flags issues in the traffic as it crawls, such as missing headers and cookie flags, without sending attacks |
| Active scan | Replays requests with attack payloads to probe for injection, XSS and more |

The active scan sends **real attacks**. Point ZAP only at Juice Shop, and expect it to be noisy and
to slow the app down. The number and order of alerts vary between runs.

**Manual Explore** on the Quick Start tab launches a browser that sends its traffic through ZAP,
much like Burp's **Open browser**.

### Task 2: triage the alerts

For each High and Medium alert:

1. Read ZAP's explanation and the evidence (the request and response).
2. Reproduce it in Burp Repeater or with `curl`.
3. Record it as **confirmed** or **false positive**, with the reason.

**Expected result:** every High and Medium alert is marked confirmed or false positive, with a reason.

**Explanation**

An alert is a **suspicion**, not a proof. A scanner can't know what the app is meant to do, so it
reports things that look like a bug. If you can reproduce the alert by hand, it's confirmed. If you
can't, or the behaviour is intended, it's a false positive. A report of unchecked scanner output
wastes the reader's time.

ZAP also runs headless in CI. The `zaproxy/action-baseline` GitHub Action runs a passive scan against
a deployed environment and reports the alerts. You'll consider it in
[Task 3](https://crispy-carnival-2mrp9kz.pages.github.io/cybersecurity/devsecops/task-3-security-pipeline).

**Fix:** depends on the alert. ZAP links each one to an explanation and a remediation.

---

## Quiz

Click an answer to check it. Pick one before you open any of them.

**1. What is ZAP's automated scan good for?**

<details><summary>A) Proving a single bug by editing one request by hand</summary>

> ❌ <strong>Not quite.</strong> That's Burp Repeater (Lab 9). ZAP's scan covers many pages at once.

</details>
<details><summary>B) Finding the exact password of the admin account</summary>

> ❌ <strong>Not quite.</strong> ZAP reports findings. It isn't a password cracker.

</details>
<details><summary>C) Covering a lot of ground quickly, like an inspector trying every door handle</summary>

> ✅ <strong>Correct!</strong> It's fast and broad, but it needs a person to check what it flags.

</details>
<details><summary>D) Checking a container image for vulnerable libraries</summary>

> ❌ <strong>Not quite.</strong> ZAP tests the running site, not its dependencies.

</details>

<br>

**2. Which phase crawls the site to map its pages and endpoints?**

<details><summary>A) The spider</summary>

> ✅ <strong>Correct!</strong> It maps the site so the other phases know what to look at.

</details>
<details><summary>B) The passive scan</summary>

> ❌ <strong>Not quite.</strong> The passive scan flags issues in traffic. It doesn't crawl.

</details>
<details><summary>C) The active scan</summary>

> ❌ <strong>Not quite.</strong> The active scan sends attack payloads. It doesn't map the site.

</details>
<details><summary>D) The Alerts tab</summary>

> ❌ <strong>Not quite.</strong> That's where you read the findings, not a scan phase.

</details>

<br>

**3. What does the passive scan do?**

<details><summary>A) Replays requests with attack payloads</summary>

> ❌ <strong>Not quite.</strong> That's the active scan.

</details>
<details><summary>B) Fixes the issues it finds</summary>

> ❌ <strong>Not quite.</strong> ZAP only reports. The fix is the developer's job.

</details>
<details><summary>C) Crawls the site to build a list of pages</summary>

> ❌ <strong>Not quite.</strong> That's the spider.

</details>
<details><summary>D) Flags issues such as missing headers and cookie flags in the traffic, without sending attacks</summary>

> ✅ <strong>Correct!</strong> It only watches the traffic that passes through.

</details>

<br>

**4. Why point ZAP only at Juice Shop?**

<details><summary>A) Juice Shop is the only site ZAP can scan</summary>

> ❌ <strong>Not quite.</strong> ZAP can scan other sites, which is exactly why you must stay in scope.

</details>
<details><summary>B) The active scan sends real attacks, and it's noisy and slows the app down</summary>

> ✅ <strong>Correct!</strong> Only attack systems you own or have written permission to test.

</details>
<details><summary>C) The spider can't crawl other sites</summary>

> ❌ <strong>Not quite.</strong> Scope is about permission, not about what the spider can do.

</details>
<details><summary>D) Passive scans are illegal on other sites</summary>

> ❌ <strong>Not quite.</strong> The risk is mainly the active scan's real attacks.

</details>

<br>

**5. What does <strong>Manual Explore</strong> do?**

<details><summary>A) Runs the active scan one request at a time</summary>

> ❌ <strong>Not quite.</strong> It launches a browser. It doesn't change how the active scan works.

</details>
<details><summary>B) Opens a report of every alert</summary>

> ❌ <strong>Not quite.</strong> Alerts are read on the Alerts tab.

</details>
<details><summary>C) Launches a browser that sends its traffic through ZAP, much like Burp's <strong>Open browser</strong></summary>

> ✅ <strong>Correct!</strong> You browse the site yourself while ZAP watches the traffic.

</details>
<details><summary>D) Deletes the alerts you've already triaged</summary>

> ❌ <strong>Not quite.</strong> It has nothing to do with the alert list.

</details>

<br>

**6. A High alert says the site is vulnerable. What do you do next?**

<details><summary>A) Reproduce it in Burp Repeater or with <code>curl</code>, then record it as confirmed or a false positive, with the reason</summary>

> ✅ <strong>Correct!</strong> An alert is a suspicion until you can reproduce it by hand.

</details>
<details><summary>B) Report it straight away, because ZAP is never wrong</summary>

> ❌ <strong>Not quite.</strong> Scanners guess. Unchecked alerts include false positives.

</details>
<details><summary>C) Ignore it, because High alerts are always false positives</summary>

> ❌ <strong>Not quite.</strong> High alerts are the ones to check first.

</details>
<details><summary>D) Run the active scan again until it goes away</summary>

> ❌ <strong>Not quite.</strong> Re-scanning doesn't tell you whether the bug is real.

</details>

<br>

**7. Which OWASP Top 10 category do the passive scan's missing-header and cookie-flag alerts fall under?**

<details><summary>A) A01 Broken Access Control</summary>

> ❌ <strong>Not quite.</strong> That's Lab 7's IDOR, a missing ownership check.

</details>
<details><summary>B) A05 Security Misconfiguration</summary>

> ✅ <strong>Correct!</strong> Missing headers and cookie flags are settings left off, the same category as Lab 4's findings.

</details>
<details><summary>C) A06 Vulnerable and Outdated Components</summary>

> ❌ <strong>Not quite.</strong> That's about old libraries, not about headers.

</details>
<details><summary>D) A09 Security Logging and Monitoring Failures</summary>

> ❌ <strong>Not quite.</strong> Nothing here is about logging.

</details>

<br>

**8. What's the fix for a ZAP alert?**

<details><summary>A) Turn off the passive scan</summary>

> ❌ <strong>Not quite.</strong> Hiding the alert doesn't fix the problem underneath.

</details>
<details><summary>B) Block ZAP's IP address</summary>

> ❌ <strong>Not quite.</strong> An attacker can use any tool or address.

</details>
<details><summary>C) The same fix for every alert</summary>

> ❌ <strong>Not quite.</strong> Each alert has its own cause and its own fix.

</details>
<details><summary>D) It depends on the alert. ZAP links each one to an explanation and a remediation</summary>

> ✅ <strong>Correct!</strong> Read the alert's details to see what to change.

</details>

<br>

---

**Next:** [Lab 11, Trivy](11-trivy.md)
