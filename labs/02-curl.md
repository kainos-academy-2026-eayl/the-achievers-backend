# Lab 2: curl

[← All labs](README.md) · Walkthrough: [section 2](../JUICE-SHOP-WALKTHROUGH.md#2-the-exposed-files-sensitive-data)

## Brief description

> 🗄️ **Analogy:** An office leaves its filing cabinet in the reception area, unlocked, with
> a label on every drawer. You don't need to break in. You just read the labels.

curl sends a single HTTP request and prints exactly what the server sends back, with no browser
in the way. Here you use it to browse `/ftp/`, a directory Juice Shop serves when it shouldn't.
The server returns a **directory listing**: a page naming every file in the folder. That includes
backups, a password database and config files. Browsing by hand like this is the fastest real
finding on the box.

## OWASP relevance

| Framework | Where it fits |
|---|---|
| WSTG | CONF-04 Review Old Backup and Unreferenced Files |
| Top 10 | A05 Security Misconfiguration: directory listing left switched on |
| STRIDE | Information disclosure |

## Task

```bash
curl -s http://juice-shop:3000/ftp/ | grep -oE 'href="[^"]+"'
```

| Part | Meaning |
|---|---|
| `curl -s http://juice-shop:3000/ftp/` | Fetch the `/ftp/` page. `-s` hides curl's progress output |
| `\|` | Pipe the page into the next command |
| `grep -oE 'href="[^"]+"'` | Print only the links (`href="..."`), which are the file names. `-o` prints just the matching text, not the whole line. `-E` turns on extended regex, so `+` means "one or more". The pattern `[^"]+` then matches every character up to the closing quote |

**Expected result**

```
href="."
href="quarantine"
href="acquisitions.md"
href="announcement_encrypted.md"
href="coupons_2013.md.bak"
href="eastere.gg"
href="encrypt.pyc"
href="incident-support.kdbx"
href="legal.md"
href="package-lock.json.bak"
href="package.json.bak"
href="suspicious_errors.yml"
```

**Explanation**

The server hands any visitor a list of every file in the folder. The important ones:

| File | Why it matters |
|---|---|
| `package.json.bak` | A backup of the app's dependency list, with exact library versions to look up for known vulnerabilities |
| `incident-support.kdbx` | A KeePass password database. If an attacker cracks its master password, they get every password in it |
| `coupons_2013.md.bak` | An old backup of coupon data that might still be valid |
| `suspicious_errors.yml` | A config file that reveals how the app works internally |

The rest:

| Entry | What it is |
|---|---|
| `.` | A link to the current folder. Every listing has one, so it's not a finding |
| `quarantine` | A subfolder. More files might be hiding inside |
| `acquisitions.md` | A business document whose name suggests confidential plans |
| `announcement_encrypted.md` | An encrypted file. Its name says it's sensitive |
| `eastere.gg` | A Juice Shop easter egg, part of the game rather than a real-world risk |
| `encrypt.pyc` | Compiled Python code that could reveal how the encryption works |
| `legal.md` | A legal notice. Low risk |
| `package-lock.json.bak` | Like `package.json.bak`, but it pins every sub-dependency too |

**Fix:** never serve a file-listing directory, and keep backups and secrets out of the web root.

---

## Quiz

Click an answer to check it. Pick one before you open any of them.

**1. What does curl do in this lab?**

<details><summary>A) Brute-forces hidden directories</summary>

> ❌ <strong>Not quite.</strong> That's Gobuster (Lab 3). curl fetches one URL you give it.

</details>
<details><summary>B) Fetches one URL and prints exactly what the server returns</summary>

> ✅ <strong>Correct!</strong> It's a raw HTTP request with no browser, which makes it ideal for checking a single path.

</details>
<details><summary>C) Scans for missing security headers</summary>

> ❌ <strong>Not quite.</strong> That's Nikto (Lab 4).

</details>
<details><summary>D) Fingerprints the tech stack</summary>

> ❌ <strong>Not quite.</strong> That's httpx (Lab 1).

</details>

<br>

**2. What does <code>grep -oE 'href="[^"]+"'</code> add to the command?**

<details><summary>A) It downloads every file</summary>

> ❌ <strong>Not quite.</strong> grep only filters text. It doesn't make requests.

</details>
<details><summary>B) It hides errors</summary>

> ❌ <strong>Not quite.</strong> That's what <code>-s</code> does for curl. grep filters the output.

</details>
<details><summary>C) It encrypts the response</summary>

> ❌ <strong>Not quite.</strong> grep only searches text.

</details>
<details><summary>D) It prints only the links, so you see just the file names</summary>

> ✅ <strong>Correct!</strong> <code>-o</code> prints only the matching part, and the pattern matches each <code>href="..."</code>.

</details>

<br>

**3. Why is the <code>/ftp/</code> directory listing a problem?**

<details><summary>A) It makes the site slower</summary>

> ❌ <strong>Not quite.</strong> Speed isn't the issue. Exposure is.

</details>
<details><summary>B) Anyone can see every file name, including backups and a password database</summary>

> ✅ <strong>Correct!</strong> It's the unlocked filing cabinet with labelled drawers.

</details>
<details><summary>C) It breaks the shop's checkout</summary>

> ❌ <strong>Not quite.</strong> The listing doesn't affect app features. It leaks information.

</details>
<details><summary>D) It uses too much disk space</summary>

> ❌ <strong>Not quite.</strong> Storage isn't the risk. Who can see the files is.

</details>

<br>

**4. Which OWASP Top 10 category does a directory listing fall under?**

<details><summary>A) A03 Injection</summary>

> ❌ <strong>Not quite.</strong> No malicious input was sent. You just asked for a page.

</details>
<details><summary>B) A07 Identification and Authentication Failures</summary>

> ❌ <strong>Not quite.</strong> Nothing here involves logging in.

</details>
<details><summary>C) A05 Security Misconfiguration</summary>

> ✅ <strong>Correct!</strong> Leaving directory listing switched on is a classic misconfiguration.

</details>
<details><summary>D) A08 Software and Data Integrity Failures</summary>

> ❌ <strong>Not quite.</strong> That's about tampered updates and pipelines, not exposed folders.

</details>

<br>

**5. Why is <code>incident-support.kdbx</code> a serious find?**

<details><summary>A) It's a KeePass password database. Crack its master password and you get every password inside</summary>

> ✅ <strong>Correct!</strong> One file could unlock many accounts. It should never be in a web folder.

</details>
<details><summary>B) It's a virus</summary>

> ❌ <strong>Not quite.</strong> It's a password vault file, not malware.

</details>
<details><summary>C) It contains the site's HTML</summary>

> ❌ <strong>Not quite.</strong> <code>.kdbx</code> is KeePass's format, not a web page.

</details>
<details><summary>D) It's harmless because it's encrypted</summary>

> ❌ <strong>Not quite.</strong> Encryption only buys time. Offline cracking of a weak master password is very practical.

</details>

<br>

**6. Why would an attacker want <code>package.json.bak</code>?**

<details><summary>A) It holds the admin password</summary>

> ❌ <strong>Not quite.</strong> It lists dependencies, not credentials.

</details>
<details><summary>B) It controls the web server</summary>

> ❌ <strong>Not quite.</strong> It's a backup copy. Changing it does nothing to the live app.

</details>
<details><summary>C) It lists exact library versions, which can be looked up for known vulnerabilities</summary>

> ✅ <strong>Correct!</strong> Exact versions point to public CVEs, just like fingerprinting in Lab 1.

</details>
<details><summary>D) It isn't useful at all</summary>

> ❌ <strong>Not quite.</strong> Version lists are a gift for finding known vulnerabilities.

</details>

<br>

**7. Which WSTG test covers hunting for old backup and unreferenced files?**

<details><summary>A) CONF-04 Review Old Backup and Unreferenced Files</summary>

> ✅ <strong>Correct!</strong> <code>.bak</code> files and forgotten folders are exactly what CONF-04 looks for.

</details>
<details><summary>B) INFO-02 Fingerprint Web Server</summary>

> ❌ <strong>Not quite.</strong> That's what httpx did in Lab 1.

</details>
<details><summary>C) ATHN-07 Weak Password Policy</summary>

> ❌ <strong>Not quite.</strong> That's about login passwords, not exposed files.

</details>
<details><summary>D) INPV-05 SQL Injection</summary>

> ❌ <strong>Not quite.</strong> No injection here. That's sqlmap territory.

</details>

<br>

**8. In the filing-cabinet analogy, what's the fix?**

<details><summary>A) Rename the drawers</summary>

> ❌ <strong>Not quite.</strong> Obscure names just slow people down. The files are still reachable.

</details>
<details><summary>B) Put a "please don't look" sign on it</summary>

> ❌ <strong>Not quite.</strong> Signs don't stop anyone.

</details>
<details><summary>C) Hire someone to watch the cabinet</summary>

> ❌ <strong>Not quite.</strong> Monitoring helps you notice a leak but doesn't prevent it.

</details>
<details><summary>D) Take the cabinet out of reception: no directory listing and no backups or secrets in the web root</summary>

> ✅ <strong>Correct!</strong> Remove the exposure entirely. That's the walkthrough's fix.

</details>

<br>

---

**Next:** [Lab 3, Gobuster: find hidden paths](03-gobuster.md)
