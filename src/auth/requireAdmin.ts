import type { NextFunction, Request, Response } from "express";
import {
	InvalidTokenError,
	type SessionLookup,
	verifySessionToken,
} from "./verifySessionToken";

export function createRequireAdmin(jwtSecret: string, sessions: SessionLookup) {
	const signingKey = new TextEncoder().encode(jwtSecret);

	return async (req: Request, res: Response, next: NextFunction) => {
		try {
			const { userId, sessionId, session } = await verifySessionToken(
				req,
				signingKey,
				sessions,
			);
			// The role comes from the database, never from the token's claims.
			if (!session.user.admin) {
				res.status(403).json({ error: "Admin access required" });
				return;
			}
			if (session.user.mustChangePassword) {
				res.status(403).json({ error: "Password change required" });
				return;
			}
			res.locals.userId = userId;
			res.locals.sessionId = sessionId;
		} catch (error) {
			if (error instanceof InvalidTokenError) {
				res.status(401).json({
					error: error.missing
						? "Authentication required"
						: "Invalid or expired token",
				});
				return;
			}
			next(error);
			return;
		}
		next();
	};
}
