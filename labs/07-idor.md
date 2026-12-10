# Lab 7: Broken access control (IDOR)

[← All labs](README.md) · Walkthrough: [section 7](../JUICE-SHOP-WALKTHROUGH.md#7-broken-access-control-idor)

## Brief description

> 🗄️ **Analogy:** A hotel key card that opens every room's door, not just the one you booked. The
> front desk checked that you *have* a key card. It never checked which room it was for.

Broken access control is the most common serious bug in real apps: the server checks that you're
**logged in**, but not that the thing you're asking for is actually **yours**. An IDOR (Insecure
Direct Object Reference) is one shape of this: an ID in the request, like a basket number, that the
server hands back without checking who it belongs to. Log in as any user, change the ID, and you
get someone else's data.

## OWASP relevance

| Framework | Where it fits |
|---|---|
| WSTG | ATHZ-04 Testing for Insecure Direct Object References |
| Top 10 | A01 Broken Access Control |
| STRIDE | Elevation of privilege, Information disclosure |

## Task

```bash
# log in and keep the token
T=$(curl -s -X POST http://juice-shop:3000/rest/user/login \
     -H 'Content-Type: application/json' \
     -d '{"email":"admin@juice-sh.op","password":"admin123"}' \
     | sed -E 's/.*"token":"([^"]+)".*/\1/')

# ask for several baskets, not just your own
for id in 1 2 3; do
  curl -s -o /dev/null -w "basket/$id -> %{http_code}\n" \
    -H "Authorization: Bearer $T" http://juice-shop:3000/rest/basket/$id
done
```

| Part | Meaning |
|---|---|
| `T=$(curl ... | sed ...)` | Log in as `admin@juice-sh.op` / `admin123`, then pull just the `token` value out of the JSON response and store it in `T` |
| `-d '{"email":...,"password":...}'` | The login request body, same shape as the login form sends |
| `sed -E 's/.*"token":"([^"]+)".*/\1/'` | Replace the whole line with just the part captured between the quotes after `"token":"`, leaving only the token |
| `for id in 1 2 3; do ... done` | Repeat the next request for basket IDs `1`, `2` and `3` |
| `-o /dev/null` | Throw away the response body; only the status code matters here |
| `-w "basket/$id -> %{http_code}\n"` | Print the basket ID and the HTTP status code curl got back |
| `-H "Authorization: Bearer $T"` | Attach the logged-in session's token to each request |

**Expected result**

```
basket/1 -> 200
basket/2 -> 200
basket/3 -> 200
```

**Explanation**

Every basket comes back `200`, including baskets 2 and 3, which don't belong to the account that
logged in. The server checked that the `Authorization` header held a **valid** token. It never
checked that the basket ID in the URL matched the user that token belongs to.

This is the IDOR: the basket ID is a **direct reference** to a row in the database, and the server
exposes it with no ownership check at all. Try the same idea by forcing your way to the admin area
in the browser, and compare how it feels to confirm it in **Burp**: log in, open your own basket,
send the request to Repeater, and change the ID by hand.

**Fix:** check ownership on every request, server side. Never rely on an ID being hard to guess.

---

## Quiz

Click an answer to check it. Pick one before you open any of them.

**1. What is an IDOR?**

<details><summary>A) A missing security header</summary>

> ❌ <strong>Not quite.</strong> That's Lab 4's territory. IDOR is about object ownership, not headers.

</details>
<details><summary>B) A direct reference, like an ID, that the server hands back without checking who it belongs to</summary>

> ✅ <strong>Correct!</strong> That's the hotel key card that opens every room.

</details>
<details><summary>C) A SQL injection in the login form</summary>

> ❌ <strong>Not quite.</strong> That's Lab 6. IDOR doesn't need any injection at all.

</details>
<details><summary>D) A weak password</summary>

> ❌ <strong>Not quite.</strong> This flaw doesn't depend on the password's strength.

</details>

<br>

**2. What does the server check correctly here, and what does it miss?**

<details><summary>A) It checks you're logged in; it doesn't check the basket is yours</summary>

> ✅ <strong>Correct!</strong> A valid token is enough to get any basket, not just your own.

</details>
<details><summary>B) It checks nothing at all</summary>

> ❌ <strong>Not quite.</strong> Without any token, the request would be rejected. The token is checked.

</details>
<details><summary>C) It checks the basket is yours, but not that you're logged in</summary>

> ❌ <strong>Not quite.</strong> That's backwards. It's the ownership check that's missing.

</details>
<details><summary>D) It checks your IP address</summary>

> ❌ <strong>Not quite.</strong> Nothing in this request involves an IP check.

</details>

<br>

**3. In the command, what does <code>sed -E 's/.*"token":"([^"]+)".*/\1/'</code> do?**

<details><summary>A) Deletes the token from the response</summary>

> ❌ <strong>Not quite.</strong> It keeps the token; everything else is what gets removed.

</details>
<details><summary>B) Pulls out just the token value from the JSON response</summary>

> ✅ <strong>Correct!</strong> It replaces the whole line with only the captured part between the quotes.

</details>
<details><summary>C) Encrypts the token</summary>

> ❌ <strong>Not quite.</strong> No encryption happens here, only text extraction.

</details>
<details><summary>D) Sends the token to the server</summary>

> ❌ <strong>Not quite.</strong> That's what <code>-H "Authorization: Bearer $T"</code> does later.

</details>

<br>

**4. Why does the loop try baskets <code>1</code>, <code>2</code> and <code>3</code> instead of just one?**

<details><summary>A) To test the server's speed</summary>

> ❌ <strong>Not quite.</strong> The point is ownership, not performance.

</details>
<details><summary>B) To find the correct basket by trial and error</summary>

> ❌ <strong>Not quite.</strong> The logged-in account's actual basket ID isn't the question here.

</details>
<details><summary>C) To show the bug isn't limited to one basket; several IDs you don't own all come back <code>200</code></summary>

> ✅ <strong>Correct!</strong> One success could be a fluke. Three in a row shows the pattern.

</details>
<details><summary>D) Because <code>curl</code> requires at least three requests</summary>

> ❌ <strong>Not quite.</strong> <code>curl</code> has no such requirement; the loop is written that way on purpose.

</details>

<br>

**5. What does the <code>200</code> status code on <code>basket/2</code> and <code>basket/3</code> prove?**

<details><summary>A) Those baskets don't exist</summary>

> ❌ <strong>Not quite.</strong> A missing basket would typically return a different status, not <code>200</code>.

</details>
<details><summary>B) The server returned the data for baskets that aren't the logged-in user's</summary>

> ✅ <strong>Correct!</strong> <code>200</code> means success: the server handed the data over.

</details>
<details><summary>C) The login failed</summary>

> ❌ <strong>Not quite.</strong> A failed login wouldn't produce a usable token at all.

</details>
<details><summary>D) The request was blocked</summary>

> ❌ <strong>Not quite.</strong> A block would show as an error status, not <code>200</code>.

</details>

<br>

**6. How would you confirm this same finding in Burp?**

<details><summary>A) Log in, open your own basket, send the request to Repeater, and change the ID by hand</summary>

> ✅ <strong>Correct!</strong> That's the walkthrough's manual way of reproducing the same bug.

</details>
<details><summary>B) Run sqlmap against the basket endpoint</summary>

> ❌ <strong>Not quite.</strong> This isn't a SQL injection; there's no query to inject into here.

</details>
<details><summary>C) Use Nikto to scan for the bug</summary>

> ❌ <strong>Not quite.</strong> Nikto checks for known misconfigurations, not per-request ownership bugs.

</details>
<details><summary>D) Use Gobuster to brute-force basket IDs</summary>

> ❌ <strong>Not quite.</strong> Gobuster finds hidden paths, not individual record IDs like this.

</details>

<br>

**7. Which OWASP Top 10 category does this fall under?**

<details><summary>A) A01 Broken Access Control</summary>

> ✅ <strong>Correct!</strong> Users reaching data that isn't theirs is the core of this category.

</details>
<details><summary>B) A03 Injection</summary>

> ❌ <strong>Not quite.</strong> No input here is treated as code; it's a missing ownership check.

</details>
<details><summary>C) A05 Security Misconfiguration</summary>

> ❌ <strong>Not quite.</strong> That's Lab 4's missing headers and open CORS, a settings problem, not a logic gap.

</details>
<details><summary>D) A06 Vulnerable and Outdated Components</summary>

> ❌ <strong>Not quite.</strong> That's about old libraries, unrelated to this bug.

</details>

<br>

**8. What's the defender's fix?**

<details><summary>A) Make basket IDs longer and harder to guess</summary>

> ❌ <strong>Not quite.</strong> The walkthrough is explicit: never rely on an ID being hard to guess.

</details>
<details><summary>B) Check ownership on every request, server side</summary>

> ✅ <strong>Correct!</strong> The server must verify the basket belongs to the token's user, every time.

</details>
<details><summary>C) Require a stronger password to log in</summary>

> ❌ <strong>Not quite.</strong> Password strength doesn't affect what a valid session can then access.

</details>
<details><summary>D) Remove the <code>Authorization</code> header requirement</summary>

> ❌ <strong>Not quite.</strong> Removing that check would make things worse, not better.

</details>

<br>

---

**Next:** [Lab 8, DOM-based XSS](08-xss.md)
