// Converts a ZAP JSON report into SARIF so findings appear in GitHub code scanning.
// ZAP findings are about URLs, not source files, so each result points at the URL path.
// Usage: node zap-to-sarif.mjs <report_json.json> <output.sarif>
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const [inputPath, outputPath] = process.argv.slice(2);
if (!inputPath || !outputPath) {
	console.error(
		"Usage: node zap-to-sarif.mjs <report_json.json> <output.sarif>",
	);
	process.exit(1);
}

const report = JSON.parse(readFileSync(inputPath, "utf8"));

// ZAP risk codes: 0 informational, 1 low, 2 medium, 3 high.
const levels = ["note", "note", "warning", "error"];
const securitySeverities = [undefined, "3.0", "5.5", "8.0"];

const stripHtml = (text = "") =>
	text
		.replace(/<\/p>\s*<p>/g, "\n\n")
		.replace(/<[^>]+>/g, "")
		.trim();

const rules = new Map();
const results = [];

for (const site of report.site ?? []) {
	for (const alert of site.alerts ?? []) {
		const risk = Number(alert.riskcode);
		// alertRef is unique per alert; one plugin can raise several different alerts.
		const ruleId = `zap-${alert.alertRef ?? alert.pluginid}`;

		if (!rules.has(ruleId)) {
			const tags = ["security", "dast"];
			if (alert.cweid && alert.cweid !== "-1")
				tags.push(`external/cwe/cwe-${alert.cweid}`);
			const securitySeverity = securitySeverities[risk];
			rules.set(ruleId, {
				id: ruleId,
				name: alert.name ?? alert.alert,
				shortDescription: { text: alert.name ?? alert.alert },
				fullDescription: { text: stripHtml(alert.desc) },
				help: {
					text: [stripHtml(alert.solution), stripHtml(alert.reference)]
						.filter(Boolean)
						.join("\n\n"),
				},
				helpUri: `https://www.zaproxy.org/docs/alerts/${alert.pluginid}/`,
				defaultConfiguration: { level: levels[risk] ?? "note" },
				properties: {
					tags,
					...(securitySeverity && { "security-severity": securitySeverity }),
				},
			});
		}

		for (const instance of alert.instances ?? []) {
			const url = new URL(instance.uri);
			const path = url.pathname.replace(/^\/+/, "") || "index";
			const details = [
				instance.param && `Parameter: ${instance.param}`,
				instance.evidence && `Evidence: ${instance.evidence}`,
			]
				.filter(Boolean)
				.join(". ");

			results.push({
				ruleId,
				level: levels[risk] ?? "note",
				message: {
					text: `${alert.name ?? alert.alert} on ${instance.method} ${url.pathname}${details ? `. ${details}` : ""}`,
				},
				locations: [
					{
						physicalLocation: {
							artifactLocation: { uri: path },
							region: { startLine: 1 },
						},
					},
				],
				// The location isn't a real file, so supply a stable fingerprint for alert tracking.
				partialFingerprints: {
					primaryLocationLineHash: createHash("sha256")
						.update(
							[
								ruleId,
								instance.method,
								url.pathname,
								instance.param ?? "",
							].join("|"),
						)
						.digest("hex"),
				},
			});
		}
	}
}

const sarif = {
	$schema: "https://json.schemastore.org/sarif-2.1.0.json",
	version: "2.1.0",
	runs: [
		{
			tool: {
				driver: {
					name: "OWASP ZAP",
					version: report["@version"],
					informationUri: "https://www.zaproxy.org/",
					rules: [...rules.values()],
				},
			},
			results,
		},
	],
};

writeFileSync(outputPath, `${JSON.stringify(sarif, null, 2)}\n`);
console.log(
	`Wrote ${results.length} ZAP findings across ${rules.size} rules to ${outputPath}`,
);
