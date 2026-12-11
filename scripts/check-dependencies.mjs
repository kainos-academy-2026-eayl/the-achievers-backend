// Dependency gate for CI. Fails when:
//   1. a direct dependency is a major version behind (npm outdated),
//   2. npm audit reports a vulnerability at or above DEP_CHECK_MIN_SEVERITY,
//   3. open Dependabot alerts at or above DEP_CHECK_MIN_SEVERITY exist
//      (only when DEPENDABOT_ALERTS_TOKEN is set).
// Run `npm ci` first so installed versions match package-lock.json.
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";

const SEVERITIES = ["low", "moderate", "high", "critical"];
const minSeverity = process.env.DEP_CHECK_MIN_SEVERITY ?? "critical";
if (!SEVERITIES.includes(minSeverity)) {
	console.error(
		`DEP_CHECK_MIN_SEVERITY must be one of ${SEVERITIES.join(", ")} (got "${minSeverity}")`,
	);
	process.exit(2);
}
const atOrAboveThreshold = (severity) =>
	SEVERITIES.indexOf(severity) >= SEVERITIES.indexOf(minSeverity);

const runNpmJson = (args) => {
	const result = spawnSync("npm", [...args, "--json"], {
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
	});
	// npm outdated/audit exit non-zero when they find something, so parse stdout regardless.
	try {
		return JSON.parse(result.stdout);
	} catch {
		console.error(`Could not parse output of "npm ${args.join(" ")}":`);
		console.error(result.stdout || result.stderr);
		process.exit(2);
	}
};

const major = (version) => Number.parseInt(version.split(".")[0], 10);

const findOutdated = () => {
	const outdated = runNpmJson(["outdated"]);
	const rows = [];
	for (const [name, info] of Object.entries(outdated)) {
		const { current, latest } = info;
		// Skip pre-release "latest" tags (e.g. 8.0.0-rc.1) and packages that are not installed.
		if (!current || !latest || latest.includes("-")) continue;
		if (major(latest) > major(current)) {
			rows.push({ name, current, latest });
		}
	}
	return rows;
};

const findAuditIssues = () => {
	const audit = runNpmJson(["audit"]);
	if (audit.error) {
		console.error(`npm audit failed: ${audit.error.summary ?? audit.error.code}`);
		process.exit(2);
	}
	const rows = [];
	for (const vuln of Object.values(audit.vulnerabilities ?? {})) {
		if (!atOrAboveThreshold(vuln.severity)) continue;
		const advisories = vuln.via
			.filter((v) => typeof v === "object")
			.map((v) => v.url)
			.filter(Boolean);
		const viaPackages = vuln.via.filter((v) => typeof v === "string");
		const fix = vuln.fixAvailable;
		rows.push({
			name: vuln.name,
			severity: vuln.severity,
			range: vuln.range,
			details: [...new Set(advisories)].join(", ") || `via ${viaPackages.join(", ")}`,
			fix:
				fix === true
					? "npm audit fix"
					: fix
						? `upgrade ${fix.name} to ${fix.version}${fix.isSemVerMajor ? " (major)" : ""}`
						: "no fix available",
		});
	}
	return rows;
};

const findDependabotAlerts = async () => {
	const token = process.env.DEPENDABOT_ALERTS_TOKEN;
	const repository = process.env.GITHUB_REPOSITORY;
	if (!token || !repository) {
		return {
			skipped: "DEPENDABOT_ALERTS_TOKEN is not set; skipping the Dependabot alerts check.",
			rows: [],
		};
	}
	const severities = SEVERITIES.filter(atOrAboveThreshold).join(",");
	const apiUrl = process.env.GITHUB_API_URL ?? "https://api.github.com";
	const url = `${apiUrl}/repos/${repository}/dependabot/alerts?state=open&severity=${severities}&per_page=100`;
	const response = await fetch(url, {
		headers: {
			Authorization: `Bearer ${token}`,
			Accept: "application/vnd.github+json",
			"X-GitHub-Api-Version": "2022-11-28",
		},
	});
	if (!response.ok) {
		console.error(
			`Dependabot alerts API returned ${response.status}. Check that Dependabot alerts are enabled for ${repository} and that the token can read them.`,
		);
		process.exit(2);
	}
	const alerts = await response.json();
	return {
		rows: alerts.map((alert) => ({
			name: alert.dependency.package.name,
			severity: alert.security_advisory.severity,
			range: alert.security_vulnerability.vulnerable_version_range,
			details: alert.html_url,
			fix: alert.security_vulnerability.first_patched_version
				? `upgrade to ${alert.security_vulnerability.first_patched_version.identifier}`
				: "no patched version",
		})),
	};
};

const markdownTable = (headers, rows) =>
	[
		`| ${headers.join(" | ")} |`,
		`| ${headers.map(() => "---").join(" | ")} |`,
		...rows.map((row) => `| ${row.join(" | ")} |`),
	].join("\n");

const outdated = findOutdated();
const auditIssues = findAuditIssues();
const dependabot = await findDependabotAlerts();

const sections = [];
if (outdated.length > 0) {
	sections.push({
		title: `Outdated dependencies (a major version behind): ${outdated.length}`,
		headers: ["Package", "Current", "Latest"],
		rows: outdated.map((o) => [o.name, o.current, o.latest]),
		help: "Upgrade each package to the latest major version (npm install <package>@latest).",
	});
}
if (auditIssues.length > 0) {
	sections.push({
		title: `npm audit: ${auditIssues.length} package(s) with ${minSeverity} or higher severity`,
		headers: ["Package", "Severity", "Vulnerable range", "Advisory", "Fix"],
		rows: auditIssues.map((a) => [a.name, a.severity, a.range, a.details, a.fix]),
		help: "Run npm audit for the full report, then apply the fix shown.",
	});
}if (dependabot.rows.length > 0) {
	sections.push({
		title: `Open Dependabot alerts (${minSeverity} or higher): ${dependabot.rows.length}`,
		headers: ["Package", "Severity", "Vulnerable range", "Alert", "Fix"],
		rows: dependabot.rows.map((a) => [a.name, a.severity, a.range, a.details, a.fix]),
		help: "Fix the dependency (the alert closes itself once the lockfile is updated on main) or dismiss the alert in the repository's Security tab with a reason.",
	});
}

if (dependabot.skipped) console.log(`::warning::${dependabot.skipped}`);

const summaryFile = process.env.GITHUB_STEP_SUMMARY;
const writeSummary = (text) => {
	if (summaryFile) appendFileSync(summaryFile, `${text}\n`);
};

if (sections.length === 0) {
	console.log(
		`Dependency check passed: no major-version-outdated packages and no ${minSeverity}+ vulnerabilities.`,
	);
	writeSummary("## Dependency check passed");
	if (dependabot.skipped) writeSummary(`> ${dependabot.skipped}`);
	process.exit(0);
}

writeSummary("## Dependency check failed");
for (const section of sections) {
	console.log(`\n${section.title}`);
	console.table(
		section.rows.map((row) =>
			Object.fromEntries(section.headers.map((header, i) => [header, row[i]])),
		),
	);
	console.log(section.help);
	console.log(`::error title=${section.title}::${section.rows.map((r) => r[0]).join(", ")}`);
	writeSummary(`### ${section.title}\n\n${markdownTable(section.headers, section.rows)}\n\n${section.help}\n`);
}
console.log("\nSee the README section 'Dependency check' for how to resolve this.");
process.exit(1);
