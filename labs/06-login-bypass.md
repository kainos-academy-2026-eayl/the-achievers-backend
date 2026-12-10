# Lab 6: Manual SQLi login bypass

[← All labs](README.md) · Walkthrough: [section 6](../JUICE-SHOP-WALKTHROUGH.md#6-manual-sqli-the-login-bypass)

## Brief description

> 🔑 **Analogy:** A bouncer's question is "is anyone on the list named what you just said?" Ask a
> question that's always true, no matter the name, and the bouncer waves you in as whoever's
> first on the list.

Lab 5 used sqlmap to automate finding and exploiting SQL injection. This lab is the same flaw, but
done by hand, in the login box instead of the search box. It proves why you never trust input: a
single crafted string in the `email` field changes the meaning of the server's query and logs you
in as someone else, with no password at all.

## OWASP relevance

| Framework | Where it fits |
|---|---|
| WSTG | INPV-05 Testing for SQL Injection |
| Top 10 | A03 Injection: input the app treats as code |
| STRIDE | Spoofing and Elevation of privilege |

## Task

```bash
curl -s -X POST http://juice-shop:3000/rest/user/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"'"'"' OR 1=1--","password":"x"}'
```

| Part | Meaning |
|---|---|
| `-X POST ... /rest/user/login` | Send the request the login form itself sends |
| `-H 'Content-Type: application/json'` | Tell the server the body is JSON, matching what the login form sends |
| `-d '{"email":"'"'"' OR 1=1--","password":"x"}'` | The request body. The `email` value is `' OR 1=1--`; the extra quoting (`'"'"'`) is just shell escaping so a single quote ends up inside the JSON string |
| `"password":"x"` | Any password. It's never checked, because the injected `email` value breaks out of its place in the query first |

**Expected result**

```json
{"authentication":{"token":"eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9...","bid":1,"umail":"admin@juice-sh.op"}}
```

**Explanation**

The response is a JSON object with an `authentication.token`: a JWT (JSON Web Token). Decoding it
(for example at [jwt.io](https://jwt.io)) shows its payload includes `"email":"admin@juice-sh.op"`
and `"role":"admin"`. You're logged in as the administrator, and you never supplied a correct
password.

`' OR 1=1--` does this to the server's query:

- The leading `'` closes the string the server expected the email address to sit inside.
- `OR 1=1` is a condition that's always true, for every row in the table.
- `--` starts a SQL comment, so anything the server meant to add after it (like the password
  check) is never evaluated.

The query stops meaning "find the user with this exact email and password" and instead means
"find any user, because this is always true". The database returns the first matching row, which
is the first account ever created: the administrator.

**Fix:** parameterised queries, and never build authentication logic by string-concatenating
input.

---

## Quiz

Click an answer to check it. Pick one before you open any of them.

**1. What's different about this lab compared to Lab 5?**

<details><summary>A) It targets a different app</summary>

> ❌ <strong>Not quite.</strong> It's still Juice Shop.

</details>
<details><summary>B) It's the same class of bug, done by hand in the login box instead of with sqlmap in the search box</summary>

> ✅ <strong>Correct!</strong> Same root cause, different input, no automation.

</details>
<details><summary>C) It doesn't involve SQL at all</summary>

> ❌ <strong>Not quite.</strong> It's still SQL injection, just triggered manually.

</details>
<details><summary>D) It requires sqlmap</summary>

> ❌ <strong>Not quite.</strong> This one only uses curl.

</details>

<br>

**2. What does <code>OR 1=1</code> do inside the injected query?**

<details><summary>A) It deletes the row</summary>

> ❌ <strong>Not quite.</strong> Nothing is deleted here; the condition only changes which rows match.

</details>
<details><summary>B) It adds a condition that is always true, so the query matches every row</summary>

> ✅ <strong>Correct!</strong> <code>1=1</code> is true no matter what, so the whole condition becomes true.

</details>
<details><summary>C) It encrypts the password</summary>

> ❌ <strong>Not quite.</strong> No encryption happens here.

</details>
<details><summary>D) It checks that the user is active</summary>

> ❌ <strong>Not quite.</strong> That's not what this condition tests.

</details>

<br>

**3. What does the trailing <code>--</code> do?**

<details><summary>A) Starts a SQL comment, so anything the server meant to add after it is ignored</summary>

> ✅ <strong>Correct!</strong> The password check the server intended to add never runs.

</details>
<details><summary>B) Subtracts one from the result</summary>

> ❌ <strong>Not quite.</strong> It's not an arithmetic operator here.

</details>
<details><summary>C) Ends the HTTP request</summary>

> ❌ <strong>Not quite.</strong> curl's own flags end the request, not this symbol.

</details>
<details><summary>D) Escapes the quote before it</summary>

> ❌ <strong>Not quite.</strong> The leading <code>'</code> is what closes the string. <code>--</code> comments out the rest of the query.

</details>

<br>

**4. Why does <code>"password":"x"</code> work even though <code>x</code> isn't the real password?**

<details><summary>A) Juice Shop accepts any password for admin accounts</summary>

> ❌ <strong>Not quite.</strong> It's not a special case for admin; the password check never runs at all.

</details>
<details><summary>B) The injected email value makes the query always true before the password is ever checked</summary>

> ✅ <strong>Correct!</strong> The comment cuts the password check out of the query entirely.

</details>
<details><summary>C) <code>x</code> happens to match the stored password hash</summary>

> ❌ <strong>Not quite.</strong> It's not a coincidence of matching values; the check is bypassed.

</details>
<details><summary>D) Juice Shop has no passwords at all</summary>

> ❌ <strong>Not quite.</strong> Accounts do have passwords; this one just isn't checked here.

</details>

<br>

**5. Who does the server log you in as, and why?**

<details><summary>A) A random user, chosen each time</summary>

> ❌ <strong>Not quite.</strong> The result is consistent: it's the first matching row.

</details>
<details><summary>B) The administrator, because it's the first row the always-true query matches</summary>

> ✅ <strong>Correct!</strong> The first account ever created in Juice Shop is the admin.

</details>
<details><summary>C) No one; the request fails</summary>

> ❌ <strong>Not quite.</strong> The response contains a valid authentication token.

</details>
<details><summary>D) The account named in the <code>password</code> field</summary>

> ❌ <strong>Not quite.</strong> <code>password</code> is never checked here, so it can't decide who you're logged in as.

</details>

<br>

**6. The response contains a JWT. What do you learn by decoding it?**

<details><summary>A) Nothing; JWTs can't be decoded</summary>

> ❌ <strong>Not quite.</strong> A JWT's payload is readable once decoded; that's how you confirm the role.

</details>
<details><summary>B) The decoded payload shows <code>"role":"admin"</code>, confirming the bypass</summary>

> ✅ <strong>Correct!</strong> That's the proof you're logged in as the administrator.

</details>
<details><summary>C) The original SQL query that ran</summary>

> ❌ <strong>Not quite.</strong> A JWT holds the token's own claims, not the server's internal query.

</details>
<details><summary>D) The database's table names</summary>

> ❌ <strong>Not quite.</strong> That's what sqlmap's <code>--tables</code> shows in Lab 5, not a JWT.

</details>

<br>

**7. Which STRIDE categories apply here?**

<details><summary>A) Information disclosure only</summary>

> ❌ <strong>Not quite.</strong> No data is read here beyond logging in; the bigger issue is who you're logged in as.

</details>
<details><summary>B) Spoofing and Elevation of privilege</summary>

> ✅ <strong>Correct!</strong> You're pretending to be someone else (spoofing), with admin rights (elevation).

</details>
<details><summary>C) Denial of service</summary>

> ❌ <strong>Not quite.</strong> Nothing here makes the app unavailable.

</details>
<details><summary>D) Repudiation</summary>

> ❌ <strong>Not quite.</strong> This isn't about denying an action took place.

</details>

<br>

**8. What's the defender's fix?**

<details><summary>A) Require a longer password</summary>

> ❌ <strong>Not quite.</strong> The password is never checked, so its length wouldn't help.

</details>
<details><summary>B) Block the <code>'</code> character in email fields</summary>

> ❌ <strong>Not quite.</strong> Filtering specific characters is fragile and easy to work around.

</details>
<details><summary>C) Use parameterised queries, and never build authentication logic by string-concatenating input</summary>

> ✅ <strong>Correct!</strong> That's the fix from the walkthrough: input can never change the query's structure.

</details>
<details><summary>D) Log every login attempt</summary>

> ❌ <strong>Not quite.</strong> Logging helps you notice an attack after the fact; it doesn't stop this one.

</details>

<br>

---

**Next:** [Lab 7, IDOR: broken access control](07-idor.md)
