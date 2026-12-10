---
name: security-lab
description: Write a cybersecurity tool lab as a shareable markdown file (analogy, OWASP relevance, task(s), clickable multiple-choice quiz). Use when the user asks for the next Juice Shop / zap-desktop lab, a lab on a security tool, or to "do the next lab" from JUICE-SHOP-WALKTHROUGH.md.
---

# Security lab writer

Turn one section of `zap-desktop/JUICE-SHOP-WALKTHROUGH.md` into a standalone lab in
`zap-desktop/labs/`. The labs are shared with other learners, so they must be accurate,
consistent and self-contained.

**OWASP is the main reference:** Top 10 (2021), the Web Security Testing Guide (WSTG IDs such as
WSTG-INFO-02), ASVS, the Secure Headers Project and the cheat sheets. Don't invent IDs you're not sure of.

## Keep this file up to date

This file is the single source of truth for how labs look.

- **Whenever the user gives feedback** on layout, wording, structure or process, update this
  file in the same turn so the preference sticks.
- When a preference is reversed, replace the old rule. Don't keep both.
- After an update, check that the existing labs still match. Fix them, or tell the user if they don't.
- Keep the rules short. Add an example when a rule was easy to get wrong.

## Scope and structure

- Current scope: the labs on the course site's Exploitation page. **Recon, Labs 1-4:** Lab 1 is httpx,
  Lab 2 is curl, Lab 3 is Gobuster and Lab 4 is Nikto. **Exploitation, Labs 5-8:** Lab 5 is sqlmap
  (§5), Lab 6 is the login bypass (§6), Lab 7 is IDOR (§7) and Lab 8 is DOM XSS (§8). Don't write labs
  for any other walkthrough section unless the user asks.
  Lab numbers follow the course site, not the walkthrough's section numbers.
- Write only the lab the user is working on. Don't pre-write later ones.
- Use one flat file per lab in `labs/`, with no subfolders: `NN-<tool>.md`, for example
  `01-httpx.md`, `04-nikto.md`, `05-sqlmap.md`.
- Each tool gets its own lab. Never fold a second tool's commands into another lab.
- Use the word "lab", never "lesson".

## Workflow

1. **Read the matching walkthrough section.** Use **only the commands in that section.** Don't add
   extra commands, flags, tasks or "try it" steps, even if they're verified.
   - **A command counts only if it appears in a code block** in the section (or, for browser-only
     sections like DOM XSS, in its numbered steps). A command or flag that the walkthrough only
     *mentions in a sentence* doesn't count. Example: §5 says "`--dump -T Users` extracts the
     credentials", but it never shows that command, so Lab 5 must not include it as a task, a flag row
     or a quiz answer.
   - Never add commands from memory or general tool knowledge. If a lab seems to need one, ask the user first.
   - Analogies, OWASP mappings and explanations may go beyond the walkthrough.
   - The quiz may only test what's in the lab.
2. **Verify against the live container if possible:**
   `docker exec zap-desktop sh -c '<command>'`. If the real output differs from the walkthrough,
   use the real output and tell the user about the difference. Don't edit the walkthrough.
3. **Create the lab** from the template below.
4. **Update `labs/README.md`:** link the lab in its part's table (columns Lab, Tool, Finds,
   STRIDE, Status) and set its status to `✅ Ready`.
5. **Update the previous lab's `**Next:**` line** to a link to the new lab. For the last lab in scope, use `**Next:** That's the end of <Part>. More labs coming soon.`
6. **When the user shares a screenshot of their output:**
   - Check it against the expected result, and explain any extra lines, such as tool banners or warnings.
   - If it's correct, **replace the expected result with their full, real output**. No "(abridged)"
     label, and keep their line order.
   - Explain any newly visible entries in the lab (see Explanation tables).
   - Don't change unrelated parts of the lab.

## Style rules

- Be concise. Use short sentences, and no filler, hype or "AI-style" extras.
- Keep emoji to analogy boxes only. Don't add extra callouts, "Try it" or "Tip" sections, or
  headings beyond the template.
- **Analogy:** a blockquote that starts with one relevant emoji and `**Analogy:**`, for example
  `> 🏠 **Analogy:** ...`.
- **Technical explanation:** a plain paragraph straight under the analogy, with **no "Technically:" label**.
- **Task headings:**
  - One task: `## Task`, with no `### Task 1:` subheading.
  - Several tasks: `## Tasks`, with `### Task N: <short action title>`.
- **Commands that belong together** (for example, create a wordlist and then run the tool) stay in one
  code block as one task, just as the walkthrough shows them. Keep the walkthrough's comments.
- **Output that varies between runs** (sizes, ordering, timestamps): say so in one line in the Explanation.
- **Command breakdown:** explain every flag or part in a table.
- **No unexplained jargon:** if a flag relies on a concept (for example, `-E` needs regex), say what
  that concept *does* in this command, not just its name. Writing "enables extended regex" alone isn't enough. Escape pipes inside table cells as `\|`.
- **Expected result:** the exact output in a plain code block.
- **Explanation:** what each result *means*, using bullets or a table. When labelling a result,
  use finding, good defence, missing or routine.
- **Explanation tables for long outputs:** split them into two tables.
  1. `The important ones:` covers the entries that matter most, with a "Why it matters" column.
  2. `The rest:` covers every other entry, with a "What it is" column.

  Every line of the expected result should be covered by one of the two tables.
- End the task section with a `**Fix:**` line taken from the walkthrough, if the walkthrough gives one.
- Refer to other labs as "Lab N" only for Labs 1-8. Refer to other tools by name.

## Template (follow exactly)

````markdown
# Lab N: <Tool>

[← All labs](README.md) · Walkthrough: [section S](../JUICE-SHOP-WALKTHROUGH.md#<anchor>)

## Brief description

> <emoji> **Analogy:** <one or two sentences of everyday metaphor>

<What the tool does, how it works, and why it matters. 3-5 sentences.>

## OWASP relevance

| Framework | Where it fits |
|---|---|
| WSTG | <IDs and names> |
| Top 10 | <AXX Name: why> |
| <other OWASP project, only if the lab covers it> | <...> |
| STRIDE | <category from the walkthrough, or "None yet. This is reconnaissance"> |

## Task

```bash
<command>
```

| Flag | Meaning |
|---|---|
| `<flag>` | <meaning> |

**Expected result**

```
<exact output>
```

**Explanation**

<bullets, or "The important ones:" plus "The rest:" tables>

**Fix:** <from the walkthrough>

---

## Quiz

Click an answer to check it. Pick one before you open any of them.

**1. <Question>**

<details><summary>A) <option></summary>

> ❌ <strong>Not quite.</strong> <one-line reason>

</details>
<details><summary>B) <option></summary>

> ✅ <strong>Correct!</strong> <one-line reason>

</details>
<details><summary>C) <option></summary>

> ❌ <strong>Not quite.</strong> <reason>

</details>
<details><summary>D) <option></summary>

> ❌ <strong>Not quite.</strong> <reason>

</details>

<br>

**2. <Question>**
...

<br>

---

**Next:** Lab N+1, <tool>: <topic> *(coming soon)*
````

For several tasks, replace `## Task` with `## Tasks`. Give each task a `### Task N: <title>`
heading followed by the same command, flag table, expected result and explanation.

## Quiz rules

- Write 7-8 questions, each with four options (A-D) and exactly one correct answer.
- Vary which letter is correct, and don't let the same letter be correct twice in a row too often.
- Cover: what the tool does, what the command's parts do, how to read the output, the OWASP Top 10
  category, the WSTG category, the defender's fix, and the analogy.
- Every option, including the wrong ones, gets a one-line reason. Wrong options can point to the
  right tool, for example "That's Gobuster (Lab 3)".
- Only test what's in the lab. No questions about commands the lab doesn't include.
- Use `<code>` rather than backticks in the question lines and inside `<summary>`, because markdown
  doesn't render inside HTML.
- Put a blank line, then `<br>`, then a blank line after each question's last `</details>`.
  Without it the next question runs into the options.

## Before finishing, check

- [ ] Every command comes from a walkthrough code block, with no flags or commands that the walkthrough only mentions in prose
- [ ] The expected result matches the real output, either verified or from the user's screenshot
- [ ] Every line of output is explained
- [ ] Headings match the template, with no extras
- [ ] The quiz has the right spacing, varied correct letters and a reason on every option
- [ ] The README table and the previous lab's Next link are updated
