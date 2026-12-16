import type { NextFunction, Request, Response } from "express";
import {
	InvalidTokenError,
	type SessionLookup,
	verifySessionToken,
} from "./verifySessionToken";

export { TOKEN_AUDIENCE, TOKEN_ISSUER } from "./verifySessionToken";

export function createRequireAuth(jwtSecret: string, sessions: SessionLookup) {
	const signingKey = new TextEncoder().encode(jwtSecret);

	return async (req: Request, res: Response, next: NextFunction) => {
		try {
			const { userId, sessionId } = await verifySessionToken(
				req,
				signingKey,
				sessions,
			);
			res.locals.userId = userId;
			res.locals.sessionId = sessionId;
		} catch (error) {
			if (error instanceof InvalidTokenError) {
				res.status(401).json({ error: "Authentication required" });
				return;
			}
			next(error);
			return;
		}
		next();
	};
}
