# Lab 13: Checkov

[← All labs](README.md) · Walkthrough: [section 13](../JUICE-SHOP-WALKTHROUGH.md#13-checkov-infrastructure-as-code)

## Brief description

> 📐 **Analogy:** An architect's plan checker. It reads the building plans before anything is built and
> flags a front door with no lock, so you fix the drawing instead of the finished building.

The tools in earlier labs test a running app, so they don't touch the cloud setup behind it. A lot of
real breaches start there: a storage account left public, TLS left at an old version, SSH open to the
whole internet. That setup is written as **infrastructure as code** (IaC), such as Terraform or Bicep
in Azure, so it can be scanned like source code. Checkov reads IaC files and checks each setting
against a library of rules. Each failure names the exact rule and resource. It also reads Bicep, ARM
templates, Kubernetes manifests, Dockerfiles and GitHub Actions workflows.

## OWASP relevance

| Framework | Where it fits |
|---|---|
| WSTG | CONF-11 Test Cloud Storage, CRYP-01 Testing for Weak Transport Layer Security |
| Top 10 | A05 Security Misconfiguration |
| STRIDE | Information disclosure, Elevation of privilege or Tampering, depending on the setting. A public storage account is disclosure. SSH open to the world is a path to elevation |

## Task

Juice Shop has no IaC, so scan a small sample:

```bash
mkdir -p ~/iac-demo && cat > ~/iac-demo/main.tf <<'TF'
resource "azurerm_storage_account" "demo" {
  name                      = "demostorage"
  resource_group_name       = "demo-rg"
  location                  = "uksouth"
  account_tier              = "Standard"
  account_replication_type  = "LRS"
  enable_https_traffic_only = false      # should be true
  min_tls_version           = "TLS1_0"   # should be TLS1_2
  allow_blob_public_access  = true        # should be false
}
TF

checkov -d ~/iac-demo --compact
```

| Part | Meaning |
|---|---|
| `mkdir -p ~/iac-demo` | Create the folder `~/iac-demo`. `-p` means no error if it already exists |
| `&&` | Run the next command only if the one before it worked |
| `cat > ~/iac-demo/main.tf <<'TF'` | Write everything that follows, up to the line `TF`, into the file `main.tf`. The quotes around `TF` stop the shell from changing the text |
| `resource "azurerm_storage_account" "demo"` | The Terraform block: one Azure storage account, named `demo` in this file |
| `enable_https_traffic_only = false` | Allows plain HTTP to the storage account. It should be `true` |
| `min_tls_version = "TLS1_0"` | Accepts an old, weak version of TLS. It should be `TLS1_2` |
| `allow_blob_public_access = true` | Lets files in the storage account be opened by anyone. It should be `false` |
| `checkov -d ~/iac-demo` | Scan every IaC file in the folder `~/iac-demo` (`-d` is for directory) |
| `--compact` | Shorter output: show each failed check without its code snippet |

**Expected result**

```
Passed checks: 25, Failed checks: 13

CKV_AZURE_3   FAILED  Ensure that 'enable_https_traffic_only' is enabled
CKV_AZURE_44  FAILED  Ensure Storage Account uses the latest TLS version
CKV_AZURE_59  FAILED  Ensure that Storage accounts disallow public access
CKV_AZURE_10  FAILED  Ensure that SSH access is restricted from the internet
...
```

Checkov lists every failed check. This shows four of the 13, and the totals can change between
Checkov versions.

**Explanation**

The important ones:

| Check | Why it matters |
|---|---|
| `CKV_AZURE_3` | Finding. The file sets `enable_https_traffic_only = false`, so traffic to the storage account isn't forced onto HTTPS |
| `CKV_AZURE_44` | Finding. The file sets `min_tls_version = "TLS1_0"`, an old version of TLS with known weaknesses |
| `CKV_AZURE_59` | Finding. The file sets `allow_blob_public_access = true`, so stored files can be exposed to the internet. That's information disclosure |
| `CKV_AZURE_10` | Finding. SSH open to the whole internet is a path to elevation of privilege |

The rest:

| Line | What it is |
|---|---|
| `Passed checks: 25, Failed checks: 13` | The totals. Each check is one rule, and each is marked passed or failed |
| `...` | The other failed checks, left out here |

Each `CKV_AZURE_` ID is one Checkov rule for Azure, so you can search the ID to read what it checks
and how to fix it. Trivy (Lab 11) can scan IaC too, but Checkov has the widest Azure rule set.
Point Checkov at your IaC folder and wire it into CI to fail the build on new misconfigurations.

**Fix:** correct the IaC and re-scan. The code is the single source of truth.

---

## Quiz

Click an answer to check it. Pick one before you open any of them.

**1. What does Checkov find?**

<details><summary>A) Known CVEs in an app's libraries</summary>

> ❌ <strong>Not quite.</strong> That's Trivy's vulnerability scan (Lab 11).

</details>
<details><summary>B) Secrets committed to git history</summary>

> ❌ <strong>Not quite.</strong> That's Gitleaks and TruffleHog (Lab 12).

</details>
<details><summary>C) Hidden paths on a web server</summary>

> ❌ <strong>Not quite.</strong> That's Gobuster (Lab 3).

</details>
<details><summary>D) Misconfigurations in infrastructure as code, before you deploy it</summary>

> ✅ <strong>Correct!</strong> Like an architect's plan checker, it flags the problem on the drawing.

</details>

<br>

**2. Why don't the earlier labs' tools find these problems?**

<details><summary>A) The problems only exist in Juice Shop's source code</summary>

> ❌ <strong>Not quite.</strong> Juice Shop has no IaC at all, which is why the lab uses a sample.

</details>
<details><summary>B) They test the running app, not the cloud setup behind it</summary>

> ✅ <strong>Correct!</strong> The cloud setup is written as IaC, so it has to be scanned as code.

</details>
<details><summary>C) Those tools can't read text files</summary>

> ❌ <strong>Not quite.</strong> The reason is what they test, not what they can read.

</details>
<details><summary>D) Cloud setups are never misconfigured</summary>

> ❌ <strong>Not quite.</strong> A lot of real breaches start with exactly this kind of misconfiguration.

</details>

<br>

**3. What does <code>cat > ~/iac-demo/main.tf <<'TF'</code> do?**

<details><summary>A) Writes the lines that follow, up to <code>TF</code>, into the file <code>main.tf</code></summary>

> ✅ <strong>Correct!</strong> It creates the sample Terraform file that gets scanned.

</details>
<details><summary>B) Scans <code>main.tf</code> for problems</summary>

> ❌ <strong>Not quite.</strong> That's what <code>checkov -d</code> does, in the next command.

</details>
<details><summary>C) Deletes <code>main.tf</code></summary>

> ❌ <strong>Not quite.</strong> It creates the file. It doesn't delete anything.

</details>
<details><summary>D) Deploys the storage account to Azure</summary>

> ❌ <strong>Not quite.</strong> Nothing is deployed. The file is only scanned.

</details>

<br>

**4. What does <code>checkov -d ~/iac-demo --compact</code> do?**

<details><summary>A) Compresses the folder</summary>

> ❌ <strong>Not quite.</strong> <code>--compact</code> only shortens the output.

</details>
<details><summary>B) Fixes every failed check in the folder</summary>

> ❌ <strong>Not quite.</strong> Checkov only reports. You correct the code.

</details>
<details><summary>C) Scans every IaC file in the folder and prints shorter output</summary>

> ✅ <strong>Correct!</strong> <code>-d</code> is the folder to scan, and <code>--compact</code> hides the code snippets.

</details>
<details><summary>D) Scans a running website at that address</summary>

> ❌ <strong>Not quite.</strong> It reads files in a folder. It doesn't send web requests.

</details>

<br>

**5. Which setting in the sample file causes <code>CKV_AZURE_44</code> to fail?**

<details><summary>A) <code>enable_https_traffic_only = false</code></summary>

> ❌ <strong>Not quite.</strong> That one causes <code>CKV_AZURE_3</code>.

</details>
<details><summary>B) <code>allow_blob_public_access = true</code></summary>

> ❌ <strong>Not quite.</strong> That one causes <code>CKV_AZURE_59</code>.

</details>
<details><summary>C) <code>location = "uksouth"</code></summary>

> ❌ <strong>Not quite.</strong> The location isn't a security setting here.

</details>
<details><summary>D) <code>min_tls_version = "TLS1_0"</code>, which should be <code>TLS1_2</code></summary>

> ✅ <strong>Correct!</strong> TLS 1.0 is an old version, and the rule wants the latest.

</details>

<br>

**6. Which STRIDE categories fit these findings?**

<details><summary>A) Information disclosure, Elevation of privilege or Tampering, depending on the setting</summary>

> ✅ <strong>Correct!</strong> A public storage account is disclosure, and SSH open to the world is a path to elevation.

</details>
<details><summary>B) Repudiation only</summary>

> ❌ <strong>Not quite.</strong> None of these settings is about denying an action took place.

</details>
<details><summary>C) Denial of service only</summary>

> ❌ <strong>Not quite.</strong> These settings expose data or access. They don't make the app unavailable.

</details>
<details><summary>D) None. IaC misconfigurations aren't threats</summary>

> ❌ <strong>Not quite.</strong> A public storage account is a real route to a breach.

</details>

<br>

**7. Which OWASP Top 10 category covers this?**

<details><summary>A) A03 Injection</summary>

> ❌ <strong>Not quite.</strong> Nothing here treats input as code.

</details>
<details><summary>B) A05 Security Misconfiguration</summary>

> ✅ <strong>Correct!</strong> Settings left insecure are the core of this category, as with Lab 4's missing headers.

</details>
<details><summary>C) A01 Broken Access Control</summary>

> ❌ <strong>Not quite.</strong> That's Lab 7's IDOR, a missing ownership check in the app's logic.

</details>
<details><summary>D) A06 Vulnerable and Outdated Components</summary>

> ❌ <strong>Not quite.</strong> That's Lab 11's old libraries. These are settings, not libraries.

</details>

<br>

**8. What's the defender's fix?**

<details><summary>A) Switch Checkov off so the failures stop appearing</summary>

> ❌ <strong>Not quite.</strong> Hiding the report doesn't change the setting.

</details>
<details><summary>B) Change the setting in the Azure portal by hand and leave the code as it is</summary>

> ❌ <strong>Not quite.</strong> The next deploy from the code would put the bad setting back.

</details>
<details><summary>C) Correct the IaC and re-scan, because the code is the single source of truth</summary>

> ✅ <strong>Correct!</strong> Fix it in the code, then check it with Checkov again.

</details>
<details><summary>D) Delete the failed checks from the output</summary>

> ❌ <strong>Not quite.</strong> The output is only a report. The setting is still insecure.

</details>

<br>

---

**Next:** [Lab 14, testssl.sh](14-testssl.md)
