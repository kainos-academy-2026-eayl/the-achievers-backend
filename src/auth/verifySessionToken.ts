import type { Request } from "express";
import { jwtVerify } from "jose";
import type { SessionRepository, SessionWithUser } from "./sessionRepository";

export const TOKEN_ISSUER = "the-achievers-backend";
export const TOKEN_AUDIENCE = "the-achievers-api";

export type SessionLookup = Pick<SessionRepository, "findById">;

export class InvalidTokenError extends Error {
	constructor(readonly missing = false) {
		super(missing ? "Missing token" : "Invalid token");
		this.name = "InvalidTokenError";
	}
}

export interface VerifiedSession {
	userId: number;
	sessionId: string;
	session: SessionWithUser;
}

/**
 * A valid signature is not enough: the token's jti must match a session that
 * login created, so a leaked JWT secret cannot mint usable tokens.
 * Session lookup failures (e.g. database errors) are rethrown unchanged.
 */
export async function verifySessionToken(
	req: Request,
	signingKey: Uint8Array,
	sessions: SessionLookup,
): Promise<VerifiedSession> {
	const [scheme, token] = req.get("Authorization")?.split(" ") ?? [];
	if (scheme !== "Bearer" || !token) {
		throw new InvalidTokenError(true);
	}

	let userId: number;
	let sessionId: unknown;
	try {
		const { payload } = await jwtVerify(token, signingKey, {
			algorithms: ["HS256"],
			issuer: TOKEN_ISSUER,
			audience: TOKEN_AUDIENCE,
			requiredClaims: ["exp", "jti"],
		});
		userId = Number(payload.sub);
		sessionId = payload.jti;
	} catch {
		throw new InvalidTokenError();
	}
	if (!Number.isSafeInteger(userId) || userId < 1) {
		throw new InvalidTokenError();
	}
	if (typeof sessionId !== "string" || !sessionId || sessionId.length > 128) {
		throw new InvalidTokenError();
	}

	const session = await sessions.findById(sessionId);
	const sessionLifetimeMs = 60 * 60 * 1000;
	if (
		!session ||
		session.userId !== userId ||
		session.createdAt.getTime() + sessionLifetimeMs <= Date.now()
	) {
		throw new InvalidTokenError();
	}
	return { userId, sessionId, session };
}
