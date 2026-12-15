# Lab 9: Burp Suite

[← All labs](README.md) · Walkthrough: [section 9](../JUICE-SHOP-WALKTHROUGH.md#9-burp-suite-intercept-and-repeater)

## Brief description

> 📬 **Analogy:** A mail room between you and the bank. Every letter passes through it, so you can
> open one, read it, change the amount written inside, and send it on again as many times as you like.
> The bank only sees the final letter. It can't tell you edited it.

Burp Suite is how you inspect and replay web requests by hand. It's a **proxy**: your browser sends
every request through Burp first, so Burp can record it and let you change it before it reaches the
server. **HTTP history** lists everything that passed through, **Repeater** lets you edit one request
and send it again, and **Intruder** sends one request many times with a list of different payloads.
Burp is how you confirm what scanners only hint at, and the manual way to reproduce Labs 5 to 8.
The lesson is always the same: anything the client sends can be changed.

## OWASP relevance

| Framework | Where it fits |
|---|---|
| WSTG | ATHZ-04 Testing for Insecure Direct Object References; BUSL-01 Test Business Logic Data Validation |
| Top 10 | A01 Broken Access Control (the IDOR); A04 Insecure Design (trusting values the client sends) |
| STRIDE | Tampering, Elevation of privilege, Information disclosure: whatever you're testing |

## Tasks

Do these on the desktop, in Burp.

### Task 1: set up Burp and capture your traffic

1. Open **Burp Suite Community** (desktop icon or `burpsuite`). Accept the terms, choose
   **Temporary project**, then **Use Burp defaults**.
2. ZAP already uses port 8080. If both are running, go to **Proxy > Proxy settings** and set Burp's
   listener to `127.0.0.1:8081`.
3. Click **Proxy > Intercept > Open browser**.
4. In that browser, go to `http://juice-shop:3000` and log in.

| Part | Meaning |
|---|---|
| **Temporary project** | Starts a throwaway project that isn't saved when you close Burp |
| **Use Burp defaults** | Starts with Burp's standard settings, so there's nothing to configure |
| **Proxy settings > listener** | The address and port where Burp waits for your browser's traffic. Two programs can't listen on the same port, so Burp moves to `8081` |
| `127.0.0.1:8081` | `127.0.0.1` means "this machine only"; `8081` is the port Burp listens on |
| **Open browser** | Starts Burp's own Chromium, already sending its traffic through Burp. You don't have to set up certificates |
| `http://juice-shop:3000` | The local Juice Shop, as seen from inside the desktop |

Now open **Proxy > HTTP history**. Click any request to read its full request and response.

**Expected result:** your logged-in Juice Shop traffic is listed in HTTP history.

**Explanation**

HTTP history is a record of every request your browser made and every response it got back. Because
you logged in through Burp's browser, your session token is in these requests, so you can replay
them as yourself. How many requests appear, and their order, varies between runs.

### Task 2: replay the IDOR in Repeater

In HTTP history, find a `GET /rest/basket/1` request. Right-click it and choose **Send to
Repeater**. On the Repeater tab, press **Send**, then change the `1` to a `2` and press **Send**
again.

```
GET /rest/basket/1   ->  your basket
GET /rest/basket/2   ->  someone else's, and it still returns 200
```

| Part | Meaning |
|---|---|
| **Send to Repeater** | Copies the request to the Repeater tab, where you can edit it |
| **Send** | Sends the request as it's written now and shows the server's response |
| `/rest/basket/1` → `/rest/basket/2` | Changes only the basket ID. The rest of the request, including your token, stays the same |

**Expected result:** both requests return status `200`, and the second response is a basket that
isn't yours.

**Explanation**

Your token is valid, so the server answers. It never checks that basket `2` belongs to the account
that's asking. This is the same IDOR as Lab 7, confirmed by hand. The ID is a direct reference, and
nothing checks ownership.

### Task 3: change a field the UI doesn't let you edit

In Burp's browser, add a product to your basket. In HTTP history, find the request the page sent
to add it, and send it to Repeater. Change a value the page never lets you edit, such as the
quantity or the product ID, and press **Send**.

**Expected result:** the server accepts the changed value. The response shows your edit, not the
value the page would have sent.

**Explanation**

The page's buttons and fields only limit what the **browser** sends. Burp sends the request itself,
so none of those limits apply. The same workflow works on prices, IDs and hidden fields: intercept,
edit, resend. If the server accepts the edited value, it's trusting the client.

**Intruder** goes one step further. It sends a request many times with a list of payloads, for
example many basket IDs or many passwords in one run. The Community edition is rate-limited but
works.

**Fix:** depends on the finding, but the lesson is constant: anything the client sends can be
changed, so re-check it on the server.

---

## Quiz

Click an answer to check it. Pick one before you open any of them.

**1. What does Burp let you do that a browser alone doesn't?**

<details><summary>A) Scan a target for open ports</summary>

> ❌ <strong>Not quite.</strong> Burp inspects and replays web requests. It isn't a port scanner.

</details>
<details><summary>B) Read, edit and resend the requests your browser makes, like the mail room in the analogy</summary>

> ✅ <strong>Correct!</strong> Burp sits between the browser and the server so you can change what's sent.

</details>
<details><summary>C) Guess hidden paths from a wordlist</summary>

> ❌ <strong>Not quite.</strong> That's Gobuster (Lab 3).

</details>
<details><summary>D) Inject SQL into a search box automatically</summary>

> ❌ <strong>Not quite.</strong> That's sqlmap (Lab 5).

</details>

<br>

**2. Why do you change Burp's listener to <code>127.0.0.1:8081</code> when ZAP is running?**

<details><summary>A) Port 8081 is faster than 8080</summary>

> ❌ <strong>Not quite.</strong> The port number doesn't affect speed.

</details>
<details><summary>B) Juice Shop only accepts traffic on 8081</summary>

> ❌ <strong>Not quite.</strong> Juice Shop is on port 3000. The listener is where Burp waits for your browser.

</details>
<details><summary>C) ZAP already uses 8080, and two programs can't listen on the same port</summary>

> ✅ <strong>Correct!</strong> Moving Burp to 8081 avoids the clash.

</details>
<details><summary>D) It hides your traffic from ZAP</summary>

> ❌ <strong>Not quite.</strong> The change is about avoiding a port clash, not hiding anything.

</details>

<br>

**3. What's the benefit of <strong>Open browser</strong> in the Proxy tab?**

<details><summary>A) It launches Burp's own Chromium, already proxied, so you don't have to set up certificates</summary>

> ✅ <strong>Correct!</strong> Your traffic flows through Burp with no extra configuration.

</details>
<details><summary>B) It makes Juice Shop's pages load faster</summary>

> ❌ <strong>Not quite.</strong> It's about getting traffic into Burp, not speed.

</details>
<details><summary>C) It logs you in automatically</summary>

> ❌ <strong>Not quite.</strong> You still log in yourself, as step 4 says.

</details>
<details><summary>D) It disables the server's security checks</summary>

> ❌ <strong>Not quite.</strong> Burp doesn't change how the server behaves.

</details>

<br>

**4. Where do you read the full request and response for something your browser already sent?**

<details><summary>A) Intruder</summary>

> ❌ <strong>Not quite.</strong> Intruder sends requests many times with different payloads. It isn't the record.

</details>
<details><summary>B) Temporary project</summary>

> ❌ <strong>Not quite.</strong> That's a setup option about where the session is kept.

</details>
<details><summary>C) The listener settings</summary>

> ❌ <strong>Not quite.</strong> Those set where Burp listens, not what passed through it.

</details>
<details><summary>D) Proxy > HTTP history</summary>

> ✅ <strong>Correct!</strong> Every request that passed through Burp is listed there. Click one to read it in full.

</details>

<br>

**5. In Repeater, what proves the IDOR?**

<details><summary>A) <code>GET /rest/basket/2</code> is blocked with an error</summary>

> ❌ <strong>Not quite.</strong> A block would mean the server does check ownership.

</details>
<details><summary>B) <code>GET /rest/basket/2</code> still returns <code>200</code> with someone else's basket</summary>

> ✅ <strong>Correct!</strong> The token is valid, but the server never checks who the basket belongs to.

</details>
<details><summary>C) <code>GET /rest/basket/1</code> returns <code>200</code></summary>

> ❌ <strong>Not quite.</strong> That's your own basket, which you're allowed to see.

</details>
<details><summary>D) The login request returns a token</summary>

> ❌ <strong>Not quite.</strong> A token only proves you logged in, not that basket <code>2</code> is yours.

</details>

<br>

**6. What does Intruder do?**

<details><summary>A) Sends one request many times with a list of payloads, for example many basket IDs or passwords</summary>

> ✅ <strong>Correct!</strong> It automates what you'd otherwise do by hand in Repeater.

</details>
<details><summary>B) Records your browser's traffic</summary>

> ❌ <strong>Not quite.</strong> That's HTTP history.

</details>
<details><summary>C) Opens Burp's built-in browser</summary>

> ❌ <strong>Not quite.</strong> That's <strong>Open browser</strong> in the Proxy tab.

</details>
<details><summary>D) Edits one request and sends it once</summary>

> ❌ <strong>Not quite.</strong> That's Repeater. Intruder repeats a request many times.

</details>

<br>

**7. Which OWASP Top 10 category does the IDOR you reproduced in Repeater fall under?**

<details><summary>A) A03 Injection</summary>

> ❌ <strong>Not quite.</strong> Nothing you sent is treated as code. It's a missing ownership check.

</details>
<details><summary>B) A02 Cryptographic Failures</summary>

> ❌ <strong>Not quite.</strong> This isn't about weak or missing encryption.

</details>
<details><summary>C) A01 Broken Access Control</summary>

> ✅ <strong>Correct!</strong> Reaching data that isn't yours is the core of this category.

</details>
<details><summary>D) A06 Vulnerable and Outdated Components</summary>

> ❌ <strong>Not quite.</strong> That's about old libraries, unrelated to this bug.

</details>

<br>

**8. A basket quantity can't be edited in the UI, but you changed it in Repeater and the server accepted it. What's the fix?**

<details><summary>A) Hide the quantity field more carefully in the page</summary>

> ❌ <strong>Not quite.</strong> Anything in the page can be bypassed by sending the request directly.

</details>
<details><summary>B) Block Burp's browser</summary>

> ❌ <strong>Not quite.</strong> The attacker can use any tool that sends requests.

</details>
<details><summary>C) Make the product IDs harder to guess</summary>

> ❌ <strong>Not quite.</strong> A hard-to-guess value is still a value the client can change.

</details>
<details><summary>D) Re-check everything the client sends on the server</summary>

> ✅ <strong>Correct!</strong> Anything the client sends can be changed, so the server must validate it.

</details>

<br>

---

**Next:** [Lab 10, OWASP ZAP](10-zap.md)
