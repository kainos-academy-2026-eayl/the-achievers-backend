# Lab 8: DOM-based cross-site scripting (XSS)

[← All labs](README.md) · Walkthrough: [section 8](../JUICE-SHOP-WALKTHROUGH.md#8-cross-site-scripting-xss)

## Brief description

> 🎭 **Analogy:** You hand a form to a receptionist and ask them to read your name out loud. Instead
> of a name, you write down an instruction. If they read it out instead of just saying your "name",
> they've just followed your command, not announced your data.

Lab 6 and Lab 7 are server-side bugs: trusted input changes a database query or skips an ownership
check. XSS is the same root cause, **data treated as code**, but it happens in the **browser**
instead. Juice Shop's search XSS is **DOM-based**: the page itself takes what you typed and inserts
it into the HTML it's building, so if what you typed looks like HTML, the browser runs it as HTML.
The raw API response is just JSON; nothing is wrong with it. The bug is entirely in how the page
uses your input afterwards.

## OWASP relevance

| Framework | Where it fits |
|---|---|
| WSTG | CLNT-01 Testing for DOM-based Cross Site Scripting |
| Top 10 | A03 Injection: input the app treats as code |
| STRIDE | Tampering and Spoofing |

## Tasks

Do these in the desktop's browser, in the search box (the magnifier, top bar).

### Task 1: confirm the page runs your HTML

Enter a harmless tag:

```
<iframe src="x">
```

**Expected result:** an empty iframe element appears where your search term would normally show as
text.

**Explanation**

If the browser just displayed what you typed, you'd see the literal characters `<iframe src="x">`
printed on the page, the way a search term normally shows. Instead, the browser **creates an
iframe element**. That means the page inserted your input straight into the HTML it builds,
without escaping it, so the browser reads it as a tag instead of as text.

### Task 2: prove it can run a script

Now enter:

``<iframe src="javascript:alert(`xss`)">``

**Expected result:** a JavaScript alert box pops up showing `xss`.

**Explanation**

This is the same iframe as Task 1, but its `src` is a `javascript:` URL instead of a web address.
The browser runs that JavaScript inside the page, in the page's own context. On Juice Shop, this is
just an alert box. On a real site, this is a script running with every permission the page has in
your browser: it can read cookies, call the site's APIs as you, or redirect you somewhere else.

The dangerous version of this bug is **stored** XSS: instead of typing the payload into a search
box yourself, an attacker saves it in a review or a profile field. From then on, it runs in **every
visitor's** browser who views that page, with no need to trick them into typing anything.

**Fix:** escape output for its context, validate input, and add a Content Security Policy as a
safety net. ZAP and Burp both flag reflected XSS automatically; always confirm it by hand.

---

## Quiz

Click an answer to check it. Pick one before you open any of them.

**1. What makes this XSS "DOM-based" rather than just a server bug?**

<details><summary>A) The raw API response contains the malicious script</summary>

> ❌ <strong>Not quite.</strong> The walkthrough is explicit: the REST endpoint returns plain JSON. The bug is client-side.

</details>
<details><summary>B) The page itself inserts your input into the HTML it builds, so the browser runs it</summary>

> ✅ <strong>Correct!</strong> The flaw lives entirely in how the browser's own page handles your input.

</details>
<details><summary>C) It only works over HTTP, never HTTPS</summary>

> ❌ <strong>Not quite.</strong> The connection type isn't what defines "DOM-based" here.

</details>
<details><summary>D) It requires sqlmap to trigger</summary>

> ❌ <strong>Not quite.</strong> sqlmap is for SQL injection (Lab 5), unrelated to this bug.

</details>

<br>

**2. In Task 1, what tells you the page ran your HTML instead of displaying it as text?**

<details><summary>A) The search box turns red</summary>

> ❌ <strong>Not quite.</strong> Nothing about the search box's colour changes here.

</details>
<details><summary>B) An empty iframe element appears, instead of the literal characters you typed</summary>

> ✅ <strong>Correct!</strong> If it were safely escaped, you'd see <code><iframe src="x"></code> printed as plain text.

</details>
<details><summary>C) The page reloads</summary>

> ❌ <strong>Not quite.</strong> No reload is needed to see this effect.

</details>
<details><summary>D) An error message is shown</summary>

> ❌ <strong>Not quite.</strong> Nothing errors here; the tag is simply rendered.

</details>

<br>

**3. Why does <code>javascript:alert(`xss`)</code> as the iframe's <code>src</code> cause an alert?**

<details><summary>A) <code>javascript:</code> URLs make the browser run the code that follows as a script</summary>

> ✅ <strong>Correct!</strong> It's a URL scheme that executes code instead of loading a page.

</details>
<details><summary>B) <code>alert()</code> is a built-in HTML tag</summary>

> ❌ <strong>Not quite.</strong> <code>alert()</code> is a JavaScript function, not an HTML tag.

</details>
<details><summary>C) Juice Shop's server runs the script and sends back a popup</summary>

> ❌ <strong>Not quite.</strong> The script runs in your browser, not on the server.

</details>
<details><summary>D) The backticks are a special Juice Shop command</summary>

> ❌ <strong>Not quite.</strong> Backticks are ordinary JavaScript string syntax here, nothing Juice Shop-specific.

</details>

<br>

**4. On a real site, what could this same bug let an attacker's script do?**

<details><summary>A) Nothing beyond showing a popup</summary>

> ❌ <strong>Not quite.</strong> The alert is a harmless proof; the same mechanism can run any script.

</details>
<details><summary>B) Read cookies, call the site's APIs as the victim, or redirect them elsewhere</summary>

> ✅ <strong>Correct!</strong> The script runs with every permission the page has in that browser.

</details>
<details><summary>C) Change the server's database schema directly</summary>

> ❌ <strong>Not quite.</strong> That's not something a browser-side script can do directly.

</details>
<details><summary>D) Crash the web server</summary>

> ❌ <strong>Not quite.</strong> This bug runs in the victim's browser, not against server infrastructure.

</details>

<br>

**5. What's the difference between what you just did and stored XSS?**

<details><summary>A) There is no difference; they're the same attack</summary>

> ❌ <strong>Not quite.</strong> One only affects you; the other affects every visitor.

</details>
<details><summary>B) Stored XSS is saved in a review or profile, so it runs in every visitor's browser automatically</summary>

> ✅ <strong>Correct!</strong> No need to trick anyone into typing a payload themselves.

</details>
<details><summary>C) Stored XSS only works on admin accounts</summary>

> ❌ <strong>Not quite.</strong> It isn't limited to admin accounts; any viewer of the stored content is affected.

</details>
<details><summary>D) Stored XSS requires Burp to trigger</summary>

> ❌ <strong>Not quite.</strong> Burp is a tool for inspecting traffic, not a requirement for the payload to run.

</details>

<br>

**6. Which STRIDE categories apply here?**

<details><summary>A) Tampering and Spoofing</summary>

> ✅ <strong>Correct!</strong> The page's content is tampered with, and the script can act as (spoof) the victim.

</details>
<details><summary>B) Denial of service only</summary>

> ❌ <strong>Not quite.</strong> Nothing here makes the app unavailable.

</details>
<details><summary>C) Repudiation only</summary>

> ❌ <strong>Not quite.</strong> This isn't about denying an action took place.

</details>
<details><summary>D) Information disclosure only</summary>

> ❌ <strong>Not quite.</strong> Data exposure can follow from this bug, but the walkthrough names Tampering and Spoofing directly.

</details>

<br>

**7. Which OWASP Top 10 category covers this?**

<details><summary>A) A01 Broken Access Control</summary>

> ❌ <strong>Not quite.</strong> That's Lab 7's IDOR, a missing ownership check, not this.

</details>
<details><summary>B) A03 Injection</summary>

> ✅ <strong>Correct!</strong> Data treated as code is the common thread across Lab 5, 6 and this lab.

</details>
<details><summary>C) A05 Security Misconfiguration</summary>

> ❌ <strong>Not quite.</strong> That's Lab 4's missing headers and open CORS.

</details>
<details><summary>D) A06 Vulnerable and Outdated Components</summary>

> ❌ <strong>Not quite.</strong> That's about outdated libraries, unrelated to this bug.

</details>

<br>

**8. What's the defender's fix?**

<details><summary>A) Block the word "iframe" in the search box</summary>

> ❌ <strong>Not quite.</strong> Filtering one tag name is easy to work around with another payload.

</details>
<details><summary>B) Escape output for its context, validate input, and add a Content Security Policy as a safety net</summary>

> ✅ <strong>Correct!</strong> That's the walkthrough's fix, with CSP as the defence-in-depth layer.

</details>
<details><summary>C) Remove the search box entirely</summary>

> ❌ <strong>Not quite.</strong> That removes functionality instead of fixing how input is handled.

</details>
<details><summary>D) Require login before searching</summary>

> ❌ <strong>Not quite.</strong> Being logged in doesn't change whether input is safely escaped.

</details>

<br>

---

**Next:** That's the end of Exploitation. More labs coming soon.
