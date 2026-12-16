import type { Request, RequestHandler } from "express";

export interface RateLimitOptions {
	limit: number;
	windowMs: number;
	now?: () => number;
	keyFor?: (req: Request) => string | undefined;
	skipSuccessfulRequests?: boolean;
}

const sweepThreshold = 10_000;

// Fixed-window, in-memory limiter keyed by client IP
// unless keyFor returns a key. State is per process.
// With skipSuccessfulRequests, responses below 400 and rejections by a later
// rate limiter are not counted.
export function createRateLimiter({
	limit,
	windowMs,
	now = Date.now,
	keyFor,
	skipSuccessfulRequests = false,
}: RateLimitOptions): RequestHandler {
	const windows = new Map<string, { count: number; resetAt: number }>();

	return (req, res, next) => {
		const currentTime = now();
		if (windows.size >= sweepThreshold) {
			for (const [key, window] of windows) {
				if (window.resetAt <= currentTime) {
					windows.delete(key);
				}
			}
		}

		const key = keyFor?.(req) ?? req.ip ?? "unknown";
		let window = windows.get(key);
		if (!window || window.resetAt <= currentTime) {
			window = { count: 0, resetAt: currentTime + windowMs };
			windows.set(key, window);
		}

		// Rejected requests are not counted, so with skipSuccessfulRequests a
		// burst of concurrent successes cannot leave the window stuck at the limit.
		if (window.count >= limit) {
			res.locals.rateLimited = true;
			res.set("Cache-Control", "no-store");
			res.set(
				"Retry-After",
				String(Math.ceil((window.resetAt - currentTime) / 1000)),
			);
			res.status(429).json({ error: "Too many requests, try again later" });
			return;
		}

		window.count += 1;
		if (skipSuccessfulRequests) {
			res.on("finish", () => {
				// A later limiter's rejection means the request did no work, so
				// it should not use up this limiter's budget either.
				if (res.statusCode < 400 || res.locals.rateLimited === true) {
					window.count -= 1;
				}
			});
		}

		next();
	};
}
