# Lab 4: Nikto

[← All labs](README.md) · Walkthrough: [section 4](../JUICE-SHOP-WALKTHROUGH.md#4-nikto-server-misconfigurations)

## Brief description

> 🔦 **Analogy:** A building inspector walks through with a long checklist: fire doors, smoke
> alarms, locks. They don't break in. They tick off everything that's missing or set up wrong.

Nikto is a web server scanner. It runs thousands of known checks against a site: risky files,
default pages, unsafe settings, and missing **security headers** (instructions the server sends
the browser, such as "don't run scripts from other sites"). It's fast but **noisy and blunt**. It
sends a lot of requests and can crash Juice Shop if you let it run flat out, so you pace it. Treat
every hit as a lead to confirm by hand, not a proven finding.

## OWASP relevance

| Framework | Where it fits |
|---|---|
| WSTG | CONF-02 Test Application Platform Configuration, INFO-03 Review Webserver Metafiles (`robots.txt`), CLNT-07 Test Cross Origin Resource Sharing |
| Top 10 | A05 Security Misconfiguration: open CORS and missing security headers |
| Secure Headers Project | The list of headers every site should send, including CSP, HSTS and Referrer-Policy |
| STRIDE | Information disclosure, Tampering (missing headers enable clickjacking and XSS) |

## Task

```bash
nikto -h http://juice-shop:3000 -Pause 0.1 -maxtime 120s
```

| Flag | Meaning |
|---|---|
| `-h http://juice-shop:3000` | The host (target) to scan |
| `-Pause 0.1` | Wait 0.1 seconds between requests, so the scan doesn't flood and crash Juice Shop |
| `-maxtime 120s` | Stop the scan after 120 seconds, whatever it has or hasn't finished |

**Expected result**

```
-***** Pausing 0.1 second(s) per request
- Nikto v2.6.1
---------------------------------------------------------------------------
+ Target IP:          172.19.0.3
+ Target Hostname:    juice-shop
+ Target Port:        3000
+ Platform:           Unknown
+ Start Time:         2026-12-09 11:25:25 (GMT0)
---------------------------------------------------------------------------
+ Server: No banner retrieved
+ [000287] /: Retrieved access-control-allow-origin header: \*.
+ [999100] /: Uncommon header(s) 'x-recruiting' found, with contents: /#/jobs.
+ [999997] /robots.txt: Entry '/ftp/' is returned a non-forbidden or redirect HTTP code (200). See: https://portswigger.net/kb/issues/00600600_robots-txt-file
+ [999996] /robots.txt: contains 1 entry which should be manually viewed. See: https://developer.mozilla.org/en-US/docs/Glossary/Robots.txt
+ No CGI Directories found (use '-C all' to force check all possible dirs). CGI tests skipped.
+ [013587] /: Suggested security header missing: content-security-policy. See: https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP
+ [013587] /: Suggested security header missing: referrer-policy. See: https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Referrer-Policy
+ [013587] /: Suggested security header missing: strict-transport-security. See: https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Strict-Transport-Security
+ ERROR: Host maximum execution time of 120 seconds reached
+ Scan terminated: 1 error and 7 items reported on the remote host
+ End Time:           2026-12-09 11:27:26 (GMT0) (121 seconds)
---------------------------------------------------------------------------
+ 1 host(s) tested
```

**Explanation**

Each finding starts with `+`, and the number in brackets (for example `[000287]`) is Nikto's
ID for that check. Your times and target IP will differ. The important ones:

| Finding | Why it matters |
|---|---|
| `access-control-allow-origin header: *` | **Wide-open CORS.** CORS tells the browser which *other* websites may read this site's responses. `*` means any website can, so a malicious page could read Juice Shop data in a visitor's browser |
| `Uncommon header 'x-recruiting' ... /#/jobs` | A custom header that leaks a hidden page. A small information leak, but a free lead |
| `/robots.txt: Entry '/ftp/' ... (200)` | `robots.txt` asks search engines not to index `/ftp/`, but the folder is open. The "hiding" file points straight at the exposed directory from Lab 2 |
| `missing: content-security-policy` | No **CSP**, the header that tells the browser which scripts it may run. Without it, injected scripts (XSS) run freely |
| `missing: referrer-policy` | Without it, the browser can send the full URL of the current page to other sites, including any tokens in the URL |
| `missing: strict-transport-security` | No **HSTS**, the header that forces browsers to always use HTTPS. Expected in this lab because it runs on plain HTTP, but you'd flag it on a real site |

The rest:

| Line | What it is |
|---|---|
| `Pausing 0.1 second(s)`, `Nikto v2.6.1`, `Target ...`, `Start/End Time` | The scan's settings and timing |
| `Platform: Unknown` | Nikto couldn't tell what OS or server software is running |
| `Server: No banner retrieved` | No `Server` header was sent, so the software isn't advertised. That's good practice (compare Lab 1) |
| `robots.txt: contains 1 entry which should be manually viewed` | A prompt to read `robots.txt` yourself. It's the same `/ftp` entry |
| `No CGI Directories found ... CGI tests skipped` | CGI is an old way of running server scripts. There's none here, so those checks were skipped |
| `ERROR: Host maximum execution time of 120 seconds reached` | Your `-maxtime 120s` cap kicked in. Fine for a demo, but the scan didn't finish |
| `Scan terminated: 1 error and 7 items reported` | The summary: 7 findings, and the "error" is just the time cap |
| `1 host(s) tested` | You scanned one target |

Many "interesting file" hits from Nikto are false positives caused by Juice Shop's home-page
fallback (the soft 404 from Lab 3). Confirm each one with `curl` or Burp before you believe it.

**Fix:** set security headers, and mark cookies `HttpOnly; Secure; SameSite`.

---

## Quiz

Click an answer to check it. Pick one before you open any of them.

**1. What kind of tool is Nikto?**

<details><summary>A) A wordlist-based path guesser</summary>

> ❌ <strong>Not quite.</strong> That's Gobuster (Lab 3). Nikto runs a checklist of known problems.

</details>
<details><summary>B) A scanner that runs thousands of known checks for misconfigurations and risky files</summary>

> ✅ <strong>Correct!</strong> It's the building inspector with a long checklist.

</details>
<details><summary>C) A tool for reading a single page's raw response</summary>

> ❌ <strong>Not quite.</strong> That's curl (Lab 2).

</details>
<details><summary>D) A SQL injection exploiter</summary>

> ❌ <strong>Not quite.</strong> That's sqlmap. Nikto doesn't exploit anything.

</details>

<br>

**2. Why does the command use <code>-Pause 0.1</code>?**

<details><summary>A) To make the results more accurate</summary>

> ❌ <strong>Not quite.</strong> Pausing doesn't change what Nikto checks. It changes how fast it sends requests.

</details>
<details><summary>B) To hide from logging</summary>

> ❌ <strong>Not quite.</strong> Nikto is very noisy. A short pause won't hide it.

</details>
<details><summary>C) To pace the scan so it doesn't flood and crash Juice Shop</summary>

> ✅ <strong>Correct!</strong> Nikto sends a lot of requests. Pacing keeps the target alive.

</details>
<details><summary>D) To wait for the user to confirm each finding</summary>

> ❌ <strong>Not quite.</strong> It's an automatic delay between requests, not an interactive prompt.

</details>

<br>

**3. Nikto reports <code>access-control-allow-origin: *</code>. What does that mean?**

<details><summary>A) Any website can read this site's responses in a visitor's browser</summary>

> ✅ <strong>Correct!</strong> Wide-open CORS lets a malicious page read Juice Shop data through a logged-in user's browser.

</details>
<details><summary>B) Only Juice Shop can load its own pages</summary>

> ❌ <strong>Not quite.</strong> That would be a restrictive setting. <code>*</code> is the opposite.

</details>
<details><summary>C) The site forces HTTPS</summary>

> ❌ <strong>Not quite.</strong> That's HSTS, which is reported as missing.

</details>
<details><summary>D) The site blocks all scripts</summary>

> ❌ <strong>Not quite.</strong> That would be a strict CSP, which is also missing.

</details>

<br>

**4. What does a missing <code>content-security-policy</code> header make easier?**

<details><summary>A) Brute-forcing passwords</summary>

> ❌ <strong>Not quite.</strong> CSP controls scripts in the browser, not login attempts.

</details>
<details><summary>B) Finding hidden directories</summary>

> ❌ <strong>Not quite.</strong> That's Gobuster territory. CSP is a browser defence.

</details>
<details><summary>C) Downloading backups</summary>

> ❌ <strong>Not quite.</strong> File access is a server-side issue. CSP is about scripts in the page.

</details>
<details><summary>D) Cross-site scripting (XSS), because the browser has no rules about which scripts may run</summary>

> ✅ <strong>Correct!</strong> CSP is the browser's list of allowed script sources. Without it, injected scripts run freely.

</details>

<br>

**5. The scan ends with <code>ERROR: Host maximum execution time of 120 seconds reached</code>. What happened?**

<details><summary>A) Juice Shop crashed</summary>

> ❌ <strong>Not quite.</strong> The target still answered every check. The scan just hit its time limit.

</details>
<details><summary>B) Your <code>-maxtime 120s</code> cap stopped the scan before it finished</summary>

> ✅ <strong>Correct!</strong> That's expected and fine for a demo. A real assessment would let it run longer.

</details>
<details><summary>C) Nikto found a critical vulnerability</summary>

> ❌ <strong>Not quite.</strong> The "error" is about the time limit, not a finding.

</details>
<details><summary>D) The network dropped</summary>

> ❌ <strong>Not quite.</strong> A network failure would show connection errors, not a time-limit message.

</details>

<br>

**6. Why should you confirm Nikto's hits with curl or Burp?**

<details><summary>A) Nikto only works offline</summary>

> ❌ <strong>Not quite.</strong> It scanned a live server. The issue is accuracy, not connectivity.

</details>
<details><summary>B) Nikto can't read headers</summary>

> ❌ <strong>Not quite.</strong> It reads headers fine. Most of its findings come from them.

</details>
<details><summary>C) Juice Shop's home-page fallback can make fake "interesting file" hits, so some results are false positives</summary>

> ✅ <strong>Correct!</strong> The soft 404 from Lab 3 fools automated scanners. Always verify by hand.

</details>
<details><summary>D) Burp is required to save Nikto's results</summary>

> ❌ <strong>Not quite.</strong> Burp is for checking findings manually, not for storing Nikto output.

</details>

<br>

**7. Which OWASP Top 10 category covers open CORS and missing security headers?**

<details><summary>A) A05 Security Misconfiguration</summary>

> ✅ <strong>Correct!</strong> These are settings the server should have got right.

</details>
<details><summary>B) A01 Broken Access Control</summary>

> ❌ <strong>Not quite.</strong> A01 is about users reaching data or actions they shouldn't.

</details>
<details><summary>C) A03 Injection</summary>

> ❌ <strong>Not quite.</strong> Missing CSP makes injection easier, but the missing header itself is a misconfiguration.

</details>
<details><summary>D) A06 Vulnerable and Outdated Components</summary>

> ❌ <strong>Not quite.</strong> That's about old libraries, not headers.

</details>

<br>

**8. In the building-inspector analogy, what's the defender's fix?**

<details><summary>A) Hide the building so no inspector can find it</summary>

> ❌ <strong>Not quite.</strong> Hiding doesn't fix anything. The flaws are still there.

</details>
<details><summary>B) Ban the inspector</summary>

> ❌ <strong>Not quite.</strong> Blocking scanners doesn't fix the missing defences either.

</details>
<details><summary>C) Fit the missing safety features: send the security headers and mark cookies <code>HttpOnly; Secure; SameSite</code></summary>

> ✅ <strong>Correct!</strong> That's the walkthrough's fix: add the defences the checklist flagged.

</details>
<details><summary>D) Repaint the building</summary>

> ❌ <strong>Not quite.</strong> Cosmetic changes don't close real gaps.

</details>

<br>

---

**Next:** [Lab 5, sqlmap: SQL injection](05-sqlmap.md)
