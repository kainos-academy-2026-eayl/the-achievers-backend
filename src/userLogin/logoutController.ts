import { type RequestHandler, Router } from "express";
import type { SessionRepository } from "../auth/sessionRepository";

export function createLogoutRouter(
	sessions: Pick<SessionRepository, "delete">,
	requireAuth: RequestHandler,
): Router {
	const router = Router();

	router.post("/", requireAuth, async (_req, res, next) => {
		res.set("Cache-Control", "no-store");
		try {
			await sessions.delete(res.locals.sessionId);
			res.sendStatus(204);
		} catch (error) {
			next(error);
		}
	});

	return router;
}
