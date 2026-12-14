# Lab 12: Gitleaks and TruffleHog

[← All labs](README.md) · Walkthrough: [section 12](../JUICE-SHOP-WALKTHROUGH.md#12-gitleaks-and-trufflehog-secrets-in-source)

## Brief description

> 🔑 **Analogy:** Someone photocopies the office keys and leaves the copies in a filing cabinet. Even
> after you remove them from the cabinet, the photocopies are still in everyone's paperwork. Gitleaks
> and TruffleHog search the whole filing system for keys. TruffleHog also tries each one in the lock
> to see whether it still opens a door.

Developers sometimes commit **secrets** (API keys, tokens, passwords, private keys) to source
control by accident. Anyone who can read the repository can then use them. Both tools scan source for
secrets. **Gitleaks** matches text patterns that look like secrets, such as the shape of an API key or
a private key. **TruffleHog** also matches patterns, then **verifies** some of the credentials by
calling the provider to see whether they still work. A secret that still works is far more urgent
than one that's dead.

## OWASP relevance

| Framework | Where it fits |
|---|---|
| ASVS | V13.3.1: use a secrets management solution, such as a key vault, and keep secrets out of source code and build artifacts |
| Top 10 | A07 Identification and Authentication Failures: hard-coded credentials (CWE-798) |
| STRIDE | Information disclosure, often leading to Spoofing or Elevation of privilege if the secret still works |

## Tasks

### Task 1: get the source

```bash
git clone --depth 1 https://github.com/juice-shop/juice-shop.git ~/js-src
```

| Part | Meaning |
|---|---|
| `git clone` | Copy a repository to this machine |
| `--depth 1` | Copy only the latest commit, not the whole history. Faster to download |
| `https://github.com/juice-shop/juice-shop.git` | The Juice Shop source repository |
| `~/js-src` | The folder to copy it into |

**Expected result**

The repository is copied into `~/js-src`. Both scans below read from that folder.

### Task 2: scan with Gitleaks

```bash
gitleaks detect --source ~/js-src --no-banner
# leaks found: 75
```

| Part | Meaning |
|---|---|
| `gitleaks detect` | Scan for secrets |
| `--source ~/js-src` | The folder to scan |
| `--no-banner` | Don't print Gitleaks' ASCII-art banner |

**Expected result**

Gitleaks prints each finding, then a total:

```
leaks found: 75
```

**Explanation**

Each finding is a piece of text that matches the pattern of a secret, such as an API key, a token or
a private key. The total (75) can change as the repository is updated. Gitleaks only matches how
text **looks**, so a finding is a lead and not proof. It can't tell whether a secret is real, and
it can't tell whether it still works. Juice Shop is deliberately vulnerable, so many of these are
intentional. On a real project, treat each one as real until you've checked.

### Task 3: scan with TruffleHog

```bash
trufflehog --no-update filesystem ~/js-src
# surfaces hard-coded tokens and keys (6 results here)
```

| Part | Meaning |
|---|---|
| `trufflehog` | The scanner |
| `--no-update` | Don't let TruffleHog try to update itself. It can't write to a read-only location |
| `filesystem` | Scan the files in a folder |
| `~/js-src` | The folder to scan |

**Expected result**

TruffleHog surfaces hard-coded tokens and keys: **6 results** here. The exact lines vary, so the
count is the thing to compare.

**Explanation**

The two tools report different numbers (6 against 75) and complement each other. TruffleHog goes
further than pattern matching: it **verifies** some credentials by calling the provider.

| | Gitleaks | TruffleHog |
|---|---|---|
| Finds secrets by | Matching patterns (regex and entropy) | Matching patterns, then verifying some by calling the provider |
| Scans | Files and full git history | Files, git history, cloud storage and more |
| Good for | Fast pre-commit hooks and CI | Triage: is this secret still live? |

Regex is a text pattern, such as "starts with `AKIA` followed by 16 characters". Entropy measures how
random a string looks. Keys look random, so a random-looking string is a good candidate.

**Fix:** keep secrets out of code (use a vault), and rotate anything that has ever been committed.
Deleting the file isn't enough: git history keeps it forever, and so does every clone. Add a
pre-commit hook or a CI step so new secrets are blocked.

---

## Quiz

Click an answer to check it. Pick one before you open any of them.

**1. What do Gitleaks and TruffleHog find?**

<details><summary>A) Libraries with known CVEs</summary>

> ❌ <strong>Not quite.</strong> That's Trivy (Lab 11).

</details>
<details><summary>B) Hidden paths on a web server</summary>

> ❌ <strong>Not quite.</strong> That's Gobuster (Lab 3).

</details>
<details><summary>C) Secrets such as API keys, tokens, passwords and private keys committed to source control</summary>

> ✅ <strong>Correct!</strong> Like photocopied keys left in a filing cabinet.

</details>
<details><summary>D) Missing security headers</summary>

> ❌ <strong>Not quite.</strong> That's Nikto (Lab 4).

</details>

<br>

**2. What does <code>--depth 1</code> do in <code>git clone</code>?**

<details><summary>A) Copies only the latest commit, not the whole history</summary>

> ✅ <strong>Correct!</strong> It's a shallow copy, which is faster to download.

</details>
<details><summary>B) Scans one level of folders for secrets</summary>

> ❌ <strong>Not quite.</strong> <code>git clone</code> only copies. The scanning is done by the other two commands.

</details>
<details><summary>C) Limits the scan to one secret</summary>

> ❌ <strong>Not quite.</strong> It's about how much history is copied, not how many findings.

</details>
<details><summary>D) Makes the clone read-only</summary>

> ❌ <strong>Not quite.</strong> It doesn't change permissions.

</details>

<br>

**3. Why pass <code>--no-update</code> to TruffleHog?**

<details><summary>A) It makes the scan find more secrets</summary>

> ❌ <strong>Not quite.</strong> It has no effect on what gets found.

</details>
<details><summary>B) It hides secrets from the output</summary>

> ❌ <strong>Not quite.</strong> It doesn't change the results.

</details>
<details><summary>C) It deletes old versions of the scanned files</summary>

> ❌ <strong>Not quite.</strong> TruffleHog only reads the files.

</details>
<details><summary>D) So TruffleHog doesn't try to update itself in a read-only location</summary>

> ✅ <strong>Correct!</strong> It can't write there, so the update would fail.

</details>

<br>

**4. How does TruffleHog go further than Gitleaks?**

<details><summary>A) It scans only the latest commit</summary>

> ❌ <strong>Not quite.</strong> It scans files, git history, cloud storage and more.

</details>
<details><summary>B) It verifies some credentials by calling the provider, to see whether they still work</summary>

> ✅ <strong>Correct!</strong> That helps you tell a live secret from a dead one.

</details>
<details><summary>C) It rewrites git history to remove secrets</summary>

> ❌ <strong>Not quite.</strong> Neither tool changes the repository. They only report.

</details>
<details><summary>D) It only looks for passwords</summary>

> ❌ <strong>Not quite.</strong> It looks for hard-coded tokens and keys too.

</details>

<br>

**5. Why is a Gitleaks finding a lead and not proof?**

<details><summary>A) It matches how text looks, so it can't tell whether the secret is real or still works</summary>

> ✅ <strong>Correct!</strong> A string that looks like a key might be a placeholder or a dead credential.

</details>
<details><summary>B) It only scans files that have been deleted</summary>

> ❌ <strong>Not quite.</strong> It scans the files in the folder you point it at.

</details>
<details><summary>C) It can't read source code</summary>

> ❌ <strong>Not quite.</strong> Reading source code is exactly what it does.

</details>
<details><summary>D) Its findings are always false positives</summary>

> ❌ <strong>Not quite.</strong> Many findings are real. They just need checking.

</details>

<br>

**6. Which STRIDE category fits a secret left in source?**

<details><summary>A) Denial of service</summary>

> ❌ <strong>Not quite.</strong> A leaked key doesn't make the app unavailable by itself.

</details>
<details><summary>B) Repudiation</summary>

> ❌ <strong>Not quite.</strong> This isn't about denying an action took place.

</details>
<details><summary>C) Information disclosure, often leading to Spoofing or Elevation of privilege if the secret still works</summary>

> ✅ <strong>Correct!</strong> The secret is exposed, and a working one lets someone act as the owner.

</details>
<details><summary>D) Tampering only</summary>

> ❌ <strong>Not quite.</strong> The first harm is that the secret is exposed.

</details>

<br>

**7. What does ASVS V13.3.1 ask for?**

<details><summary>A) Rotating every secret every day</summary>

> ❌ <strong>Not quite.</strong> Rotation is a separate requirement. V13.3.1 is about where secrets live.

</details>
<details><summary>B) Encrypting the git repository</summary>

> ❌ <strong>Not quite.</strong> Anyone with repository access would still be able to read the secrets.

</details>
<details><summary>C) Using longer passwords</summary>

> ❌ <strong>Not quite.</strong> The problem is where a secret is stored, not how long it is.

</details>
<details><summary>D) A secrets management solution, such as a key vault, with secrets kept out of source code</summary>

> ✅ <strong>Correct!</strong> That's the fix for what these tools find.

</details>

<br>

**8. A secret was committed, then the file was deleted. Is it safe now?**

<details><summary>A) Yes, deleting the file removes the secret</summary>

> ❌ <strong>Not quite.</strong> The file is gone from the latest commit, but not from history.

</details>
<details><summary>B) No. Git history keeps it forever, and so does every clone, so rotate the secret</summary>

> ✅ <strong>Correct!</strong> Anything that has ever been committed should be treated as exposed.

</details>
<details><summary>C) Yes, if you wait a few days</summary>

> ❌ <strong>Not quite.</strong> Time doesn't remove it from history or from existing clones.

</details>
<details><summary>D) Yes, if the repository is private</summary>

> ❌ <strong>Not quite.</strong> Everyone who ever had access, and every clone, still has it.

</details>

<br>

---

**Next:** [Lab 13, Checkov](13-checkov.md)
