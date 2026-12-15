import { isIP } from "node:net";
import type { Request } from "express";

export interface AuditEntry {
	userId: string | null;
	action: string;
	target: string;
	ip: string;
}

// Only these fields are ever written, so secrets can't leak into the log.
export function writeAuditLog({ userId, action, target, ip }: AuditEntry) {
	console.log(
		JSON.stringify({
			userId,
			action,
			target,
			timestamp: new Date().toISOString(),
			ip,
		}),
	);
}

// The frontend sets X-Forwarded-For to the browser's IP. This API cannot prove
// the header came from the frontend, so the IP is for investigation only.
export function getClientIp(req: Request): string {
	const forwarded = req.get("X-Forwarded-For")?.split(",")[0]?.trim();
	if (forwarded && isIP(forwarded)) {
		return forwarded;
	}
	return req.socket.remoteAddress ?? "unknown";
}
