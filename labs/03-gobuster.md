# Lab 3: Gobuster

[← All labs](README.md) · Walkthrough: [section 3](../JUICE-SHOP-WALKTHROUGH.md#3-gobuster-find-hidden-paths)

## Brief description

> 🚪 **Analogy:** You walk down a long hotel corridor trying every door from a list of likely
> room names: "storage", "admin", "keys". Most are locked or fake. A few swing open.

Gobuster brute-forces paths. It takes a **wordlist** of likely names and requests each one
(`/ftp`, `/admin`, `/metrics`...), then reports the ones that seem to exist. That finds pages that
work but aren't linked anywhere in the UI. One catch: Juice Shop returns its normal 9,984-byte home
page for any unknown path (a "soft 404"). Unless you filter out that length, every guess looks like a hit.

## OWASP relevance

| Framework | Where it fits |
|---|---|
| WSTG | INFO-04 Enumerate Applications on Webserver, CONF-04 Review Old Backup and Unreferenced Files, CONF-05 Enumerate Infrastructure and Application Admin Interfaces |
| Top 10 | A05 Security Misconfiguration: monitoring endpoints and key folders left publicly reachable |
| STRIDE | Information disclosure |

## Task

```bash
# a tiny wordlist for the demo; use SecLists for real (see README)
printf 'ftp\napi\nrest\nadmin\nmetrics\nencryptionkeys\nsupport\n' > /tmp/w.txt
gobuster dir -u http://juice-shop:3000 -w /tmp/w.txt --exclude-length 9984
```

| Part | Meaning |
|---|---|
| `printf '...\n...' > /tmp/w.txt` | Writes a 7-word wordlist to `/tmp/w.txt`, one word per line (`\n` is a new line) |
| `gobuster dir` | Directory mode: guess paths on a web server |
| `-u http://juice-shop:3000` | Target URL |
| `-w /tmp/w.txt` | The wordlist to try |
| `--exclude-length 9984` | Ignore any response that's exactly 9,984 bytes, which is Juice Shop's fake "not found" home page |

**Expected result**

```
===============================================================
Gobuster v3.6
by OJ Reeves (@TheColonial) & Christian Mehlmauer (@firefart)
===============================================================
[+] Url:                     http://juice-shop:3000
[+] Method:                  GET
[+] Threads:                 10
[+] Wordlist:                /tmp/w.txt
[+] Negative Status codes:   404
[+] Exclude Length:          9984
[+] User Agent:              gobuster/3.6
[+] Timeout:                 10s
===============================================================
Starting gobuster in directory enumeration mode
===============================================================
/metrics              (Status: 200) [Size: 26388]
/rest                 (Status: 500) [Size: 2410]
/api                  (Status: 500) [Size: 2408]
/encryptionkeys       (Status: 200) [Size: 7955]
Progress: 7 / 8 (87.50%)
/ftp                  (Status: 200) [Size: 11328]
===============================================================
Finished
===============================================================
```

**Explanation**

The top block (`[+] ...`) just repeats your settings. Each result line shows the **path**, the
**status code** and the **size** of the response. Sizes and the order of results can differ
slightly between runs. `admin` and `support` don't appear because they returned the 9,984-byte
home page and were filtered out. The important ones:

| Path | Why it matters |
|---|---|
| `/metrics` | A Prometheus monitoring endpoint, open to anyone. It leaks internal counters and stats about the app |
| `/encryptionkeys` | A browsable folder holding `jwt.pub` and `premium.key`. Exposed key material can let an attacker forge or unlock things |
| `/ftp` | The exposed directory from Lab 2, found here without any hint |

The rest:

| Line | What it is |
|---|---|
| `/api` and `/rest` (Status: 500) | A server error on a bare request. That confirms **real endpoints** exist and are worth probing later |
| `Progress: 7 / 8` | Gobuster's progress counter, printed partway through. Not a result |

**Fix:** don't expose `/metrics` publicly, and return a real 404, not a differently sized page, for unknown paths.

---

## Quiz

Click an answer to check it. Pick one before you open any of them.

**1. What does Gobuster do?**

<details><summary>A) Reads the response headers of one page</summary>

> ❌ <strong>Not quite.</strong> That's a job for curl.

</details>
<details><summary>B) Fingerprints the server's tech stack</summary>

> ❌ <strong>Not quite.</strong> That's httpx (Lab 1).

</details>
<details><summary>C) Tries every word in a wordlist as a path and reports which ones exist</summary>

> ✅ <strong>Correct!</strong> It's trying every door on the corridor from a list of likely names.

</details>
<details><summary>D) Exploits SQL injection</summary>

> ❌ <strong>Not quite.</strong> That's sqlmap. Gobuster only discovers paths.

</details>

<br>

**2. Why does the command use <code>--exclude-length 9984</code>?**

<details><summary>A) Juice Shop returns its 9,984-byte home page for unknown paths, so without the filter every guess looks like a hit</summary>

> ✅ <strong>Correct!</strong> It's a "soft 404": a fake page with a 200 status. Filtering by its size removes the noise.

</details>
<details><summary>B) It limits the scan to 9,984 requests</summary>

> ❌ <strong>Not quite.</strong> It filters responses by size. It doesn't count requests.

</details>
<details><summary>C) It skips files bigger than 9,984 bytes</summary>

> ❌ <strong>Not quite.</strong> It only excludes responses of exactly that length.

</details>
<details><summary>D) It sets a 9,984 ms timeout</summary>

> ❌ <strong>Not quite.</strong> The timeout is shown separately as <code>10s</code> in the banner.

</details>

<br>

**3. <code>/api</code> returns Status 500. What does that tell you?**

<details><summary>A) The path doesn't exist</summary>

> ❌ <strong>Not quite.</strong> A missing path would be filtered or return 404. A 500 means something ran and failed.

</details>
<details><summary>B) You're blocked by a firewall</summary>

> ❌ <strong>Not quite.</strong> Blocking usually shows as 403. A 500 is the app itself erroring.

</details>
<details><summary>C) A real endpoint exists. It errors on a bare request, so it's worth probing later</summary>

> ✅ <strong>Correct!</strong> An error proves there's code behind the path.

</details>
<details><summary>D) The scan was successful and the server is now down</summary>

> ❌ <strong>Not quite.</strong> The server answered, so it's still up. A 500 is just that one request failing.

</details>

<br>

**4. Why is an open <code>/metrics</code> endpoint a finding?**

<details><summary>A) It makes pages load slowly</summary>

> ❌ <strong>Not quite.</strong> The risk is exposure, not speed.

</details>
<details><summary>B) Metrics are meant for the ops team. Public access leaks internal details about the app</summary>

> ✅ <strong>Correct!</strong> Monitoring data is useful to attackers for mapping and timing the system.

</details>
<details><summary>C) It lets anyone change prices</summary>

> ❌ <strong>Not quite.</strong> It's read-only data. It doesn't change the shop.

</details>
<details><summary>D) It's not a finding. Every site should have one</summary>

> ❌ <strong>Not quite.</strong> Having one is fine. Exposing it to anyone isn't.

</details>

<br>

**5. Why are <code>admin</code> and <code>support</code> missing from the results?**

<details><summary>A) Gobuster crashed before trying them</summary>

> ❌ <strong>Not quite.</strong> The scan finished. See the <code>Finished</code> line.

</details>
<details><summary>B) They're protected by a password</summary>

> ❌ <strong>Not quite.</strong> A password-protected path would usually show a 401 or 403.

</details>
<details><summary>C) They weren't in the wordlist</summary>

> ❌ <strong>Not quite.</strong> Both are in the <code>printf</code> list.

</details>
<details><summary>D) They returned the 9,984-byte home page, so the length filter hid them</summary>

> ✅ <strong>Correct!</strong> That's the soft-404 filter doing its job.

</details>

<br>

**6. What did Gobuster find that the walkthrough's result didn't show?**

<details><summary>A) <code>/encryptionkeys</code>, a folder holding <code>jwt.pub</code> and <code>premium.key</code></summary>

> ✅ <strong>Correct!</strong> Exposed key material is a serious find. Always read your own output, not just the expected one.

</details>
<details><summary>B) <code>/admin</code></summary>

> ❌ <strong>Not quite.</strong> It was filtered out as a soft 404.

</details>
<details><summary>C) <code>/support</code></summary>

> ❌ <strong>Not quite.</strong> It was filtered out as a soft 404.

</details>
<details><summary>D) Nothing. The results were identical</summary>

> ❌ <strong>Not quite.</strong> Check again: one extra 200 shows up.

</details>

<br>

**7. Which OWASP Top 10 category fits <code>/metrics</code> being publicly reachable?**

<details><summary>A) A03 Injection</summary>

> ❌ <strong>Not quite.</strong> Nothing was injected. You just requested a path.

</details>
<details><summary>B) A07 Identification and Authentication Failures</summary>

> ❌ <strong>Not quite.</strong> That covers login and session flaws.

</details>
<details><summary>C) A08 Software and Data Integrity Failures</summary>

> ❌ <strong>Not quite.</strong> That's about tampered updates and pipelines.

</details>
<details><summary>D) A05 Security Misconfiguration</summary>

> ✅ <strong>Correct!</strong> An internal endpoint left open to everyone is a deployment misconfiguration.

</details>

<br>

**8. In the hotel-corridor analogy, what's the defender's fix?**

<details><summary>A) Make every fake door the same size as the real ones</summary>

> ❌ <strong>Not quite.</strong> Close, but the real fix is an honest 404 and no open internal doors.

</details>
<details><summary>B) Lock the internal doors (no public <code>/metrics</code>) and answer "no such room" (a real 404) for unknown names</summary>

> ✅ <strong>Correct!</strong> That's the walkthrough's fix: hide internal endpoints and return a proper 404.

</details>
<details><summary>C) Rename the rooms to random words</summary>

> ❌ <strong>Not quite.</strong> Obscurity only slows a big wordlist down.

</details>
<details><summary>D) Ban the word "admin" from the corridor</summary>

> ❌ <strong>Not quite.</strong> Blocking one word doesn't stop the others.

</details>

<br>

---

**Next:** [Lab 4, Nikto: server misconfigurations](04-nikto.md)
