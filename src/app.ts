import express, {
	type Express,
	type NextFunction,
	type Request,
	type Response,
} from "express";
import helmet from "helmet";
import { createRequireAdmin } from "./auth/requireAdmin";
import { createRequireAuth } from "./auth/requireAuth";
import type { SessionRepository } from "./auth/sessionRepository";
import {
	type BackupApiService,
	createBackupRouter,
} from "./backup/backupController";
import { type CartApiService, createCartRouter } from "./cart/cartController";
import {
	createAdminOrdersRouter,
	createOrdersRouter,
	type OrderApiService,
} from "./orders/orderController";
import {
	createProductCreationRouter,
	createProductsRouter,
	createProductUpdateRouter,
} from "./products/productController";
import type { ProductService } from "./products/productService";
import { createPaymentRouter, webhook } from "./payments/paymentController";
import type { PaymentService } from "./payments/paymentService";
import { createProfileRouter } from "./profile/profileController";
import type { ProfileService } from "./profile/profileService";
import { createRateLimiter } from "./rateLimit";
import { createResetPassRouter } from "./resetPass/resetPassController";
import type { ResetPassService } from "./resetPass/resetPassService";
import {
	createReviewsRouter,
	type ReviewApiService,
} from "./reviews/reviewController";
import { createSafeWordHintRouter } from "./safeWordHint/safeWordHintController";
import type { SafeWordHintService } from "./safeWordHint/safeWordHintService";
import { createLoginRouter } from "./userLogin/loginController";
import type { LoginService } from "./userLogin/loginService";
import { createLogoutRouter } from "./userLogin/logoutController";
import { createUsersRouter } from "./userRegistration/userController";
import type { UserService } from "./userRegistration/userService";

function getClientErrorStatus(error: unknown): number | undefined {
	if (typeof error !== "object" || error === null || !("status" in error)) {
		return undefined;
	}

	const { status } = error;
	return typeof status === "number" && status >= 400 && status < 500
		? status
		: undefined;
}

function emailRateLimitKey(req: Request): string | undefined {
	const email = req.body?.email;
	return typeof email === "string"
		? `email:${email.trim().toLowerCase()}`
		: undefined;
}

export function createApp(
	userService: Pick<UserService, "register">,
	productService: Pick<ProductService, "getAll" | "getById" | "delete">,
	loginService: Pick<LoginService, "login">,
	cartService: CartApiService,
	jwtSecret: string,
	sessions: SessionRepository,
	frontendOrigin = "http://localhost:8000",
	profile?: {
		service: Pick<
			ProfileService,
			"getProfile" | "updateProfile" | "changePassword"
		>;
		jwtSecret: string;
		sessions: SessionRepository;
	},
	adminProducts?: {
		service: Pick<ProductService, "create" | "update" | "getById">;
		jwtSecret: string;
		sessions: SessionRepository;
	},
	orders?: {
		service: OrderApiService;
		payments?: PaymentService | undefined;
		jwtSecret: string;
		sessions: SessionRepository;
	},
	safeWordHintService?: Pick<SafeWordHintService, "getSafeWordHint">,
	resetPassService?: Pick<ResetPassService, "verifySafeWord" | "resetPassword">,
	reviews?: {
		service: ReviewApiService;
		jwtSecret: string;
		sessions: SessionRepository;
	},
	backup?: {
		service: BackupApiService;
		jwtSecret: string;
	},
): Express {
	const app = express();
	// Requests arrive browser -> frontend ingress -> frontend server -> this app's
	// internal ingress. The frontend forwards the browser IP in X-Forwarded-For,
	// so trust exactly those two hops for req.ip (used by the per-IP limiters).
	// A number, not true, keeps any extra client-supplied entries untrusted.
	app.set("trust proxy", 2);

	app.disable("x-powered-by");
	app.use(helmet());
	// API responses can contain personal data, so they must not be cached.
	app.use("/api", (_req, res, next) => {
		res.set("Cache-Control", "no-store");
		next();
	});

	app.use((req, res, next) => {
		res.vary("Origin");
		if (req.get("Origin") === frontendOrigin) {
			res.set("Access-Control-Allow-Origin", frontendOrigin);
			if (req.method === "OPTIONS") {
				res.set(
					"Access-Control-Allow-Methods",
					"GET, POST, PUT, PATCH, DELETE, OPTIONS",
				);
				res.set(
					"Access-Control-Allow-Headers",
					"Content-Type, X-Cart-Id, Authorization",
				);
				res.sendStatus(204);
				return;
			}
		}
		next();
	});

	if (orders?.payments) {
		app.post(
			"/api/payments/stripe/webhook",
			express.raw({ type: "application/json" }),
			webhook(orders.payments),
		);
	}

	if (backup) {
		app.use(
			"/api/admin/backup",
			createBackupRouter(
				backup.service,
				createRequireAdmin(backup.jwtSecret, sessions),
			),
		);
	}

	app.use(express.json({ limit: "10kb" }));

	app.get("/health", (_req: Request, res: Response) => {
		res.status(200).json({ status: "UP", time: new Date().toISOString() });
	});

	const usersRouter = createUsersRouter(userService);
	app.use("/api/register", usersRouter);
	app.use(
		"/api/products",
		createProductsRouter(
			productService,
			createRequireAdmin(jwtSecret, sessions),
		),
	);
	if (adminProducts) {
		app.use(
			"/api/products",
			createProductCreationRouter(
				adminProducts.service,
				createRequireAdmin(adminProducts.jwtSecret, adminProducts.sessions),
			),
		);
		app.use(
			"/api/products",
			createProductUpdateRouter(
				adminProducts.service,
				createRequireAdmin(adminProducts.jwtSecret, adminProducts.sessions),
			),
		);
	}
	app.use(
		"/api/login",
		// Per-IP cap stops one source spraying many accounts. Per-email cap stops
		// guessing against one account, even when the attacker rotates IPs.
		// Only failed attempts count, so successful logins never lock anyone out.
		createRateLimiter({
			limit: 30,
			windowMs: 15 * 60_000,
			skipSuccessfulRequests: true,
		}),
		createRateLimiter({
			limit: 5,
			windowMs: 15 * 60_000,
			skipSuccessfulRequests: true,
			keyFor: emailRateLimitKey,
		}),
		createLoginRouter(loginService),
	);
	app.use(
		"/api/logout",
		createLogoutRouter(sessions, createRequireAuth(jwtSecret, sessions)),
	);
	app.use("/api/cart", createCartRouter(cartService));
	if (profile) {
		app.use(
			"/api/me",
			createProfileRouter(
				profile.service,
				createRequireAuth(profile.jwtSecret, profile.sessions),
			),
		);
	}
	if (orders) {
		app.use(
			"/api/payments/stripe",
			createPaymentRouter(
				orders.payments,
				createRequireAuth(orders.jwtSecret, orders.sessions),
			),
		);
		app.use(
			"/api/orders",
			createOrdersRouter(
				orders.service,
				createRequireAuth(orders.jwtSecret, orders.sessions),
			),
		);
		app.use(
			"/api/admin/orders",
			createAdminOrdersRouter(
				orders.service,
				createRequireAdmin(orders.jwtSecret, orders.sessions),
			),
		);
	}
	if (safeWordHintService) {
		// The hint response reveals whether an email has an account.
		app.use(
			"/api/safe-word-hint",
			createRateLimiter({ limit: 5, windowMs: 60_000 }),
			createSafeWordHintRouter(safeWordHintService),
		);
	}
	if (reviews) {
		app.use(
			"/api/reviews",
			createReviewsRouter(
				reviews.service,
				createRequireAuth(reviews.jwtSecret, reviews.sessions),
			),
		);
	}
	if (resetPassService) {
		// Safe words are guessable, so count attempts per email rather than per IP
		// (every request reaches this API from the frontend server).
		app.use(
			"/api/reset-password",
			createRateLimiter({
				limit: 5,
				windowMs: 15 * 60_000,
				keyFor: emailRateLimitKey,
			}),
			createResetPassRouter(resetPassService),
		);
	}

	app.use(
		(error: unknown, _req: Request, res: Response, _next: NextFunction) => {
			const clientErrorStatus = getClientErrorStatus(error);
			if (clientErrorStatus !== undefined) {
				const message =
					clientErrorStatus === 413
						? "Request body is too large"
						: "Invalid request";
				res.status(clientErrorStatus).json({ error: message });
				return;
			}

			console.error("Unhandled request error", error);
			res.status(500).json({ error: "Internal server error" });
		},
	);

	return app;
}
