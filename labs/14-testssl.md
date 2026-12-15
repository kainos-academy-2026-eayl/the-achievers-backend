# Lab 14: testssl.sh

[← All labs](README.md) · Walkthrough: [section 14](../JUICE-SHOP-WALKTHROUGH.md#14-testsslsh-tls-configuration)

## Brief description

> 🔒 **Analogy:** An inspector checking a bank's armoured van. Is the lock modern or an old one that
> can be picked? Is the paperwork in date? Is it really the bank's van and not a lookalike? A van with
> no lock at all fails before the inspection even starts.

**TLS** (Transport Layer Security) is what makes `https://` private: it encrypts traffic between the
browser and the server, so nobody in between can read or change it. Not all TLS is equal. Old
protocol versions and weak **ciphers** (the encryption methods the two sides agree on) can be broken,
and a certificate can be expired or issued for the wrong site. testssl.sh connects to an HTTPS
endpoint and reports its certificate, protocols and ciphers. In this container, `testssl` and
`testssl.sh` are the same command.

## OWASP relevance

| Framework | Where it fits |
|---|---|
| WSTG | CRYP-01 Testing for Weak Transport Layer Security |
| Top 10 | A02 Cryptographic Failures |
| STRIDE | Information disclosure and Tampering: without TLS, traffic can be read or altered |

## Task

Point testssl at a site you own or are allowed to test. Never test someone else's site without
written permission.

```bash
testssl https://example.com     # a site you own or are allowed to test
```

| Part | Meaning |
|---|---|
| `testssl` | Run testssl.sh |
| `https://example.com` | The HTTPS endpoint to test. It must be an `https://` address, because testssl only tests TLS |

**Expected result**

A report that covers:

- **Protocols:** is TLS 1.0 or 1.1 still enabled? Is TLS 1.3 available?
- **Ciphers:** are weak or export-grade ciphers accepted?
- **The certificate:** expiry, chain, hostname match and key size
- **Headers:** is HSTS set?
- **Known vulnerabilities:** such as Heartbleed, POODLE and ROBOT

The report's exact lines depend on the site you test. For comparison, the local Juice Shop is **plain
HTTP on port 3000**, so testssl correctly refuses it:

```
Fatal error: "http" is not what you meant probably
```

**Explanation**

| Check | What it means |
|---|---|
| Protocols | Old versions (TLS 1.0 and 1.1) have known weaknesses. Modern servers should offer TLS 1.2 or later, and ideally TLS 1.3 |
| Ciphers | Weak or export-grade ciphers are deliberately weak encryption that can be broken. A server shouldn't accept them |
| The certificate | Proves the server is who it says it is. An expired certificate, a broken chain, a name that doesn't match the site, or a short key all fail this |
| Headers (HSTS) | A header telling browsers to always use HTTPS for this site |
| Known vulnerabilities | Specific, named flaws in TLS software and protocols, such as Heartbleed, POODLE and ROBOT |

The `Fatal error` for Juice Shop is testssl saying you gave it an `http` address, and there's no TLS
to test. That is itself the finding: **no TLS at all**. Anyone on the network path can read or change
the traffic. The app needs HTTPS in front of it before any of the checks above matter.

**Fix:** HTTPS everywhere, TLS 1.2 or later, HSTS, and certificates that renew automatically. In
Azure, App Service, Front Door and Application Gateway all let you set a minimum TLS version, and
Checkov (Lab 13) checks that you have.

---

## Quiz

Click an answer to check it. Pick one before you open any of them.

**1. What does testssl.sh check?**

<details><summary>A) Whether a site is vulnerable to SQL injection</summary>

> ❌ <strong>Not quite.</strong> That's sqlmap (Lab 5). testssl looks at TLS, not at the app's inputs.

</details>
<details><summary>B) An HTTPS endpoint's certificate, protocols and ciphers</summary>

> ✅ <strong>Correct!</strong> Like inspecting the van's lock, paperwork and identity.

</details>
<details><summary>C) Which folders are hidden on a web server</summary>

> ❌ <strong>Not quite.</strong> That's Gobuster (Lab 3).

</details>
<details><summary>D) Which libraries have known CVEs</summary>

> ❌ <strong>Not quite.</strong> That's Trivy (Lab 11).

</details>

<br>

**2. Why does testssl refuse to scan the local Juice Shop?**

<details><summary>A) Juice Shop blocks scanners</summary>

> ❌ <strong>Not quite.</strong> The refusal comes from testssl, because of the kind of address it was given.

</details>
<details><summary>B) testssl can only scan sites outside your network</summary>

> ❌ <strong>Not quite.</strong> Where the site is doesn't matter. The protocol does.

</details>
<details><summary>C) Juice Shop's certificate has expired</summary>

> ❌ <strong>Not quite.</strong> There's no certificate at all, because there's no TLS.

</details>
<details><summary>D) Juice Shop is plain HTTP on port 3000, so there's no TLS to test</summary>

> ✅ <strong>Correct!</strong> testssl only tests TLS, and an <code>http</code> address has none.

</details>

<br>

**3. What is the finding when testssl refuses the local Juice Shop?**

<details><summary>A) TLS 1.0 is still enabled</summary>

> ❌ <strong>Not quite.</strong> That would need TLS to be present in the first place.

</details>
<details><summary>B) The certificate has the wrong hostname</summary>

> ❌ <strong>Not quite.</strong> There's no certificate to compare.

</details>
<details><summary>C) No TLS at all, so traffic can be read or altered by anyone on the path</summary>

> ✅ <strong>Correct!</strong> That's Information disclosure and Tampering.

</details>
<details><summary>D) Nothing. A refusal means the site is secure</summary>

> ❌ <strong>Not quite.</strong> The refusal is itself the problem: nothing is encrypted.

</details>

<br>

**4. Which of these is a protocol check?**

<details><summary>A) Whether TLS 1.0 or 1.1 is still enabled, and whether TLS 1.3 is available</summary>

> ✅ <strong>Correct!</strong> Old versions have known weaknesses, so they should be off.

</details>
<details><summary>B) Whether the key is long enough</summary>

> ❌ <strong>Not quite.</strong> That's a certificate check.

</details>
<details><summary>C) Whether HSTS is set</summary>

> ❌ <strong>Not quite.</strong> That's a header check.

</details>
<details><summary>D) Whether the site is vulnerable to Heartbleed</summary>

> ❌ <strong>Not quite.</strong> That's a known-vulnerability check.

</details>

<br>

**5. Which of these does the certificate check cover?**

<details><summary>A) Which ciphers are accepted</summary>

> ❌ <strong>Not quite.</strong> That's the cipher check.

</details>
<details><summary>B) Expiry, chain, hostname match and key size</summary>

> ✅ <strong>Correct!</strong> Together they show that the server is who it says it is.

</details>
<details><summary>C) Which TLS versions are on offer</summary>

> ❌ <strong>Not quite.</strong> That's the protocol check.

</details>
<details><summary>D) Whether the page is vulnerable to XSS</summary>

> ❌ <strong>Not quite.</strong> That's Lab 8. testssl doesn't test page content.

</details>

<br>

**6. What does HSTS do?**

<details><summary>A) Encrypts the database</summary>

> ❌ <strong>Not quite.</strong> HSTS is a header, and it isn't about stored data.

</details>
<details><summary>B) Renews the certificate automatically</summary>

> ❌ <strong>Not quite.</strong> Renewal is a separate part of the fix.

</details>
<details><summary>C) Blocks weak ciphers</summary>

> ❌ <strong>Not quite.</strong> Ciphers are configured on the server, not by this header.

</details>
<details><summary>D) Tells browsers to always use HTTPS for the site</summary>

> ✅ <strong>Correct!</strong> A missing HSTS header is one of the things testssl reports.

</details>

<br>

**7. Which OWASP Top 10 category covers this?**

<details><summary>A) A02 Cryptographic Failures</summary>

> ✅ <strong>Correct!</strong> Weak or missing encryption in transit is the core of this category.

</details>
<details><summary>B) A01 Broken Access Control</summary>

> ❌ <strong>Not quite.</strong> That's Lab 7's IDOR, a missing ownership check.

</details>
<details><summary>C) A03 Injection</summary>

> ❌ <strong>Not quite.</strong> Nothing here treats input as code.

</details>
<details><summary>D) A06 Vulnerable and Outdated Components</summary>

> ❌ <strong>Not quite.</strong> That's Lab 11's old libraries.

</details>

<br>

**8. What's the defender's fix?**

<details><summary>A) Hide the server's version number</summary>

> ❌ <strong>Not quite.</strong> That doesn't encrypt anything.

</details>
<details><summary>B) Block testssl's IP address</summary>

> ❌ <strong>Not quite.</strong> An attacker can use any tool or address.

</details>
<details><summary>C) HTTPS everywhere, TLS 1.2 or later, HSTS, and certificates that renew automatically</summary>

> ✅ <strong>Correct!</strong> Encrypt everything, with modern settings, and don't let certificates lapse.

</details>
<details><summary>D) Use HTTP on a less common port</summary>

> ❌ <strong>Not quite.</strong> A different port doesn't add any encryption.

</details>

<br>

---

**Next:** That's the end of Infrastructure. More labs coming soon.
