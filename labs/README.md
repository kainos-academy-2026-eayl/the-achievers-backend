# Juice Shop labs

Bite-sized labs that go with the [Juice Shop walkthrough](../JUICE-SHOP-WALKTHROUGH.md).
Each lab covers one tool: what it is, the command, what the output means, and a short
multiple-choice quiz. The main reference throughout is **OWASP**: the Top 10, the Web
Security Testing Guide (WSTG) and ASVS.

> **Scope.** Only point these tools at the local Juice Shop (`http://juice-shop:3000`).
> Testing anything else without written permission is illegal (Computer Misuse Act 1990).

## Before you start

```bash
cd zap-desktop
docker compose up -d
docker exec -it zap-desktop bash   # run every lab's commands from in here
```

## Recon

Attackers start by learning what they're facing. Recon is quiet and cheap, and it often
turns up real findings before a single malicious payload is sent.

| Lab | Tool | Finds | STRIDE | Status |
|---|---|---|---|---|
| [Lab 1](01-httpx.md) | httpx | What the target is | (recon only) | ✅ Ready |
| [Lab 2](02-curl.md) | curl | A browsable folder of backups | Information disclosure | ✅ Ready |
| [Lab 3](03-gobuster.md) | Gobuster | Hidden paths such as `/metrics` | Information disclosure | ✅ Ready |
| [Lab 4](04-nikto.md) | Nikto | Missing security headers, open CORS | Information disclosure, Tampering | ✅ Ready |

## Exploitation

Recon told you what's there. Now you prove it can be abused.

| Lab | Tool | Finds | STRIDE | Status |
|---|---|---|---|---|
| [Lab 5](05-sqlmap.md) | sqlmap | SQL injection in product search | Tampering → Information disclosure | ✅ Ready |
| [Lab 6](06-login-bypass.md) | Manual SQLi | Login bypass via injection | Spoofing, Elevation of privilege | ✅ Ready |
| [Lab 7](07-idor.md) | curl / Burp | Broken access control (IDOR) | Elevation of privilege, Information disclosure | ✅ Ready |
| [Lab 8](08-xss.md) | Browser | DOM-based cross-site scripting | Tampering, Spoofing | ✅ Ready |

## How each lab is laid out

1. **Brief description**: an analogy, then the technical explanation
2. **OWASP relevance**: where it fits in the Top 10, WSTG and related OWASP projects
3. **Task(s)**: each with a command, expected result and explanation
4. **Quiz**: multiple choice. Click an option to see whether it's right or wrong, and why.
