# Lab 1: httpx

[← All labs](README.md) · Walkthrough: [section 1](../JUICE-SHOP-WALKTHROUGH.md#1-httpx-what-is-it)

## Brief description

> 🏠 **Analogy:** Before anyone tries a lock, they walk past the house. Is it the right address?
> Are the lights on? What kind of door is it? httpx is that walk past.

httpx sends an HTTP request to a target and reports what comes back:
whether it's alive, the status code, the page title, and clues about the technology stack.
It doesn't attack anything. It confirms the target and fingerprints it. Known technology
means known weaknesses: a version such as `Express 4.17.1` points straight at a list of CVEs.

## OWASP relevance

| Framework | Where it fits |
|---|---|
| WSTG | INFO-02 Fingerprint Web Server, INFO-08 Fingerprint Web Application Framework |
| Top 10 | A05 Security Misconfiguration: leaking versions or a too-open config |
| STRIDE | None yet. This is reconnaissance, not a threat |

## Task

```bash
httpx -u http://juice-shop:3000 -title -tech-detect -sc
```

| Flag | Meaning |
|---|---|
| `-u http://juice-shop:3000` | Target URL: the Juice Shop container on port 3000 |
| `-title` | Grab the page's `<title>` |
| `-tech-detect` | Guess the tech stack from headers, cookies and page content |
| `-sc` | Show the HTTP status code |

**Expected result**

```
http://juice-shop:3000 [200] [OWASP Juice Shop]
```

**Explanation**

- `[200]` means the server is up and answered. The lights are on.
- `[OWASP Juice Shop]` is the page title. It confirms you've hit the right, in-scope target.
- No technology is listed because Juice Shop doesn't advertise its stack in its headers (Nikto checks the headers in Lab 4).
- Other codes: a `403` means the server is up but refusing you, a `404` means that path
  doesn't exist, and no response means nothing is listening.
- The banner, the `[INF] ... (outdated)` line and the `[WRN] UI Dashboard` line are tool
  messages, not findings. Add `-silent` to hide them.

---

## Quiz

Click an answer to check it. Pick one before you open any of them.

**1. What is httpx's main job in this lab?**

<details><summary>A) Exploit SQL injection in the login form</summary>

> ❌ <strong>Not quite.</strong> That's sqlmap. httpx doesn't attack anything.

</details>
<details><summary>B) Confirm the target is alive and fingerprint what it's running</summary>

> ✅ <strong>Correct!</strong> httpx is reconnaissance: is it up, what is it, and what's it built with?

</details>
<details><summary>C) Brute-force hidden directories</summary>

> ❌ <strong>Not quite.</strong> That's Gobuster (Lab 3). httpx only checks the URL you give it.

</details>
<details><summary>D) Scan Docker images for vulnerable packages</summary>

> ❌ <strong>Not quite.</strong> That's Trivy. httpx talks to a live web server, not an image.

</details>

<br>

**2. httpx returns <code>[403]</code>. What does that tell you?**

<details><summary>A) The server is down</summary>

> ❌ <strong>Not quite.</strong> A server that's down doesn't respond at all. A 403 is a reply, so something is running.

</details>
<details><summary>B) The page doesn't exist</summary>

> ❌ <strong>Not quite.</strong> A missing page returns 404 Not Found, not 403.

</details>
<details><summary>C) The server is up but refusing access</summary>

> ✅ <strong>Correct!</strong> 403 Forbidden means someone's home but won't open the door.

</details>
<details><summary>D) The request succeeded</summary>

> ❌ <strong>Not quite.</strong> Success is 200 OK. Any 4xx code means the request was rejected.

</details>

<br>

**3. Why check the page title, not just the status code?**

<details><summary>A) Titles hold the admin password</summary>

> ❌ <strong>Not quite.</strong> Titles are public page names. They don't contain credentials.

</details>
<details><summary>B) To confirm you've hit the intended, in-scope target</summary>

> ✅ <strong>Correct!</strong> A 200 only proves <em>something</em> answered. The title proves it's the thing you're allowed to test.

</details>
<details><summary>C) Status codes are always wrong</summary>

> ❌ <strong>Not quite.</strong> Status codes are reliable. They just don't tell you <em>which</em> app answered.

</details>
<details><summary>D) The title tells you the database type</summary>

> ❌ <strong>Not quite.</strong> The title is just display text. Database details come from deeper testing.

</details>

<br>

**4. <code>-tech-detect</code> shows <code>Express 4.17.1</code>. Why does that help an attacker?**

<details><summary>A) They can look up known vulnerabilities for that exact version</summary>

> ✅ <strong>Correct!</strong> Exact versions point to public CVEs and exploits. If you know the lock model, you can look up how to pick it.

</details>
<details><summary>B) It gives them a valid login</summary>

> ❌ <strong>Not quite.</strong> A version number isn't a credential.

</details>
<details><summary>C) It turns off the firewall</summary>

> ❌ <strong>Not quite.</strong> Reading a header has no effect on the server's defences.

</details>
<details><summary>D) It doesn't help them at all</summary>

> ❌ <strong>Not quite.</strong> It helps a lot: it narrows down which known weaknesses to try.

</details>

<br>

**5. A server sends <code>X-Powered-By: Express</code>. Which OWASP Top 10 category does a defender file this under?**

<details><summary>A) A01 Broken Access Control</summary>

> ❌ <strong>Not quite.</strong> A01 is about users reaching things they shouldn't, such as IDOR.

</details>
<details><summary>B) A03 Injection</summary>

> ❌ <strong>Not quite.</strong> A03 is about untrusted input being run as code or queries, such as SQLi.

</details>
<details><summary>C) A05 Security Misconfiguration</summary>

> ✅ <strong>Correct!</strong> Leaking stack details is a misconfiguration. Fix it with <code>app.disable('x-powered-by')</code>.

</details>
<details><summary>D) A07 Identification and Authentication Failures</summary>

> ❌ <strong>Not quite.</strong> A07 is about login and session weaknesses, not information leaks in headers.

</details>

<br>

**6. Which OWASP WSTG category does this lab belong to?**

<details><summary>A) INFO: Information Gathering</summary>

> ✅ <strong>Correct!</strong> WSTG-INFO-02 and INFO-08 cover fingerprinting the server and the framework.

</details>
<details><summary>B) ATHN: Authentication Testing</summary>

> ❌ <strong>Not quite.</strong> ATHN tests login mechanisms. We haven't touched a login yet.

</details>
<details><summary>C) INPV: Input Validation Testing</summary>

> ❌ <strong>Not quite.</strong> INPV covers injection and XSS. httpx doesn't send malicious input.

</details>
<details><summary>D) CRYP: Cryptography</summary>

> ❌ <strong>Not quite.</strong> CRYP covers TLS and encryption. That's testssl.sh.

</details>

<br>

**7. In the house analogy, httpx is most like…**

<details><summary>A) Picking the lock</summary>

> ❌ <strong>Not quite.</strong> That would be exploitation. httpx only looks.

</details>
<details><summary>B) Kicking the door in</summary>

> ❌ <strong>Not quite.</strong> That's a full-on attack. Recon is quiet observation.

</details>
<details><summary>C) Walking past to check the address and the type of door</summary>

> ✅ <strong>Correct!</strong> Look, don't touch. Recon comes before any attack.

</details>
<details><summary>D) Changing the locks</summary>

> ❌ <strong>Not quite.</strong> That's the defender's job: remediation, not recon.

</details>

<br>

---

**Next:** [Lab 2, curl: exposed files](02-curl.md)
