# Lab 11: Trivy

[← All labs](README.md) · Walkthrough: [section 11](../JUICE-SHOP-WALKTHROUGH.md#11-trivy-vulnerable-dependencies)

## Brief description

> 🥫 **Analogy:** Checking the ingredients on a packaged food against a recall list. You don't need the
> recipe. The label already lists every ingredient and its version, and the recall list says which
> ones are known to be unsafe.

Modern apps are mostly other people's code: libraries, which have libraries of their own. When a
flaw is found in one of them, it's given a **CVE** (Common Vulnerabilities and Exposures) ID and a
severity, and a fixed version is usually released. Trivy reads the list of packages inside an app or
a container image, compares each name and version against a database of known CVEs, and reports the
matches. You don't need the source code, because the image already contains the dependencies.

## OWASP relevance

| Framework | Where it fits |
|---|---|
| WSTG | No direct test. Trivy reads a package list, it doesn't test the running app |
| Top 10 | A06 Vulnerable and Outdated Components |
| STRIDE | Varies by CVE. Many enable Tampering or Information disclosure |

## Task

```bash
trivy image --scanners vuln --severity HIGH,CRITICAL bkimminich/juice-shop:latest
```

| Flag | Meaning |
|---|---|
| `image` | Scan a container image: everything packaged inside it, including the app's libraries |
| `--scanners vuln` | Look only for known vulnerabilities (CVEs) in the packages |
| `--severity HIGH,CRITICAL` | Show only the HIGH and CRITICAL findings, and hide the lower ones |
| `bkimminich/juice-shop:latest` | The image to scan: publisher `bkimminich`, image `juice-shop`, tag `latest` (the newest published version) |

`trivy image` pulls the image straight from its registry. It can't see images that exist only in
your machine's Docker, because the container has no access to them.

**Expected result**

**10 CRITICAL and 12 HIGH** vulnerabilities, for example:

```
crypto-js  CVE-2023-46233  CRITICAL  3.3.0 -> fixed in 4.2.0
           PBKDF2 1,000 times weaker than specified
```

This is one entry. Trivy lists every finding, and the totals and entries change as the image and
Trivy's vulnerability database are updated.

**Explanation**

| Part | Meaning |
|---|---|
| `crypto-js` | The library that has the flaw |
| `CVE-2023-46233` | The public ID of the flaw. Search it to read the full report |
| `CRITICAL` | How severe it is, the top of the scale |
| `3.3.0` | The version installed in the image |
| `-> fixed in 4.2.0` | The first version without the flaw. Upgrading is the fix |
| `PBKDF2 1,000 times weaker than specified` | What the flaw is. Password hashes made by this library are far easier to crack |

Juice Shop ships deliberately outdated libraries. This is exactly what real supply-chain risk looks
like. Not every CVE is exploitable in your app: a flaw in a feature you never call may not matter.
If you accept one, record why.

**Fix:** keep dependencies patched, and fail the build on new HIGH or CRITICAL findings.

---

## Quiz

Click an answer to check it. Pick one before you open any of them.

**1. What does Trivy find in this lab?**

<details><summary>A) Pages and endpoints hidden on a website</summary>

> ❌ <strong>Not quite.</strong> That's Gobuster (Lab 3).

</details>
<details><summary>B) Known vulnerabilities (CVEs) in an app's dependencies and container image</summary>

> ✅ <strong>Correct!</strong> It matches package versions against a database of known flaws.

</details>
<details><summary>C) SQL injection in a search box</summary>

> ❌ <strong>Not quite.</strong> That's sqlmap (Lab 5). Trivy doesn't send requests to the running app.

</details>
<details><summary>D) Alerts from a crawl of the running site</summary>

> ❌ <strong>Not quite.</strong> That's ZAP (Lab 10). Trivy reads package lists.

</details>

<br>

**2. Why don't you need the source code for this scan?**

<details><summary>A) Trivy downloads the source from GitHub</summary>

> ❌ <strong>Not quite.</strong> Trivy reads the published image. It doesn't fetch source.

</details>
<details><summary>B) Trivy guesses the libraries from the app's behaviour</summary>

> ❌ <strong>Not quite.</strong> It reads the real package list. It doesn't guess.

</details>
<details><summary>C) Juice Shop has no dependencies</summary>

> ❌ <strong>Not quite.</strong> It has plenty, which is why the scan finds so much.

</details>
<details><summary>D) The published image already contains the app's libraries, with their versions</summary>

> ✅ <strong>Correct!</strong> Like the label on food, the image lists what's inside it.

</details>

<br>

**3. What does <code>--severity HIGH,CRITICAL</code> do?**

<details><summary>A) Shows only the HIGH and CRITICAL findings and hides the lower ones</summary>

> ✅ <strong>Correct!</strong> It keeps the report to the findings that matter most.

</details>
<details><summary>B) Fixes the HIGH and CRITICAL findings</summary>

> ❌ <strong>Not quite.</strong> Trivy only reports. Upgrading the library is the fix.

</details>
<details><summary>C) Scans only the packages named HIGH and CRITICAL</summary>

> ❌ <strong>Not quite.</strong> Those are severity levels, not package names.

</details>
<details><summary>D) Makes the scan run faster by skipping the pull</summary>

> ❌ <strong>Not quite.</strong> It filters what's shown. It has nothing to do with pulling the image.

</details>

<br>

**4. What does <code>--scanners vuln</code> tell Trivy to look for?**

<details><summary>A) Missing security headers</summary>

> ❌ <strong>Not quite.</strong> That's Nikto (Lab 4).

</details>
<details><summary>B) Hidden folders on the web server</summary>

> ❌ <strong>Not quite.</strong> That's Gobuster (Lab 3).

</details>
<details><summary>C) Known vulnerabilities (CVEs) in the packages</summary>

> ✅ <strong>Correct!</strong> It limits the scan to matching package versions against known flaws.

</details>
<details><summary>D) Which web server the site runs</summary>

> ❌ <strong>Not quite.</strong> That's httpx (Lab 1).

</details>

<br>

**5. What does <code>3.3.0 -> fixed in 4.2.0</code> tell you?**

<details><summary>A) Version 3.3.0 is the fixed one</summary>

> ❌ <strong>Not quite.</strong> 3.3.0 is the vulnerable version that's installed.

</details>
<details><summary>B) The image has 3.3.0 installed, and 4.2.0 is the first version without the flaw</summary>

> ✅ <strong>Correct!</strong> Upgrading <code>crypto-js</code> to 4.2.0 or later removes this CVE.

</details>
<details><summary>C) The flaw will be fixed after 4.2.0 is released</summary>

> ❌ <strong>Not quite.</strong> 4.2.0 is already released. That's why the fix is available now.

</details>
<details><summary>D) Trivy has upgraded the library for you</summary>

> ❌ <strong>Not quite.</strong> Trivy never changes the image. It only reports.

</details>

<br>

**6. Why can't <code>trivy image</code> scan an image that exists only in your machine's Docker?**

<details><summary>A) Trivy only scans images with the tag <code>latest</code></summary>

> ❌ <strong>Not quite.</strong> The tag isn't the limit. Access to the image is.

</details>
<details><summary>B) Local images have no libraries inside</summary>

> ❌ <strong>Not quite.</strong> They contain libraries like any other image.

</details>
<details><summary>C) The scan needs the Juice Shop container to be stopped</summary>

> ❌ <strong>Not quite.</strong> Whether it's running makes no difference here.

</details>
<details><summary>D) It pulls from the registry, and the container has no access to your machine's Docker</summary>

> ✅ <strong>Correct!</strong> That's why you scan the published image.

</details>

<br>

**7. Which OWASP Top 10 category covers this?**

<details><summary>A) A06 Vulnerable and Outdated Components</summary>

> ✅ <strong>Correct!</strong> Outdated libraries with known CVEs are the core of this category.

</details>
<details><summary>B) A01 Broken Access Control</summary>

> ❌ <strong>Not quite.</strong> That's Lab 7's IDOR, a missing ownership check.

</details>
<details><summary>C) A03 Injection</summary>

> ❌ <strong>Not quite.</strong> That's Labs 5, 6 and 8, where input is treated as code.

</details>
<details><summary>D) A05 Security Misconfiguration</summary>

> ❌ <strong>Not quite.</strong> That's Lab 4's missing headers and open CORS, settings left wrong, not old libraries.

</details>

<br>

**8. What's the defender's fix?**

<details><summary>A) Hide the version numbers of the libraries</summary>

> ❌ <strong>Not quite.</strong> The flaw is still there, whether or not anyone can see the version.

</details>
<details><summary>B) Scan once a year</summary>

> ❌ <strong>Not quite.</strong> New CVEs appear all the time, so one scan goes stale.

</details>
<details><summary>C) Keep dependencies patched, and fail the build on new HIGH or CRITICAL findings</summary>

> ✅ <strong>Correct!</strong> Patching removes known flaws, and a failing build stops new ones slipping in.

</details>
<details><summary>D) Delete the CVE from the database</summary>

> ❌ <strong>Not quite.</strong> The database only records flaws. Removing an entry doesn't remove the flaw.

</details>

<br>

---

**Next:** [Lab 12, Gitleaks and TruffleHog](12-gitleaks-trufflehog.md)
