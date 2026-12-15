import * as argon2 from "argon2";
import express from "express";
import { SignJWT } from "jose";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { activateAdmin } from "../src/adminActivation";
import { createApp } from "../src/app";
import { createRequireAdmin } from "../src/auth/requireAdmin";
import { createRequireAuth } from "../src/auth/requireAuth";
import type {
	SessionRepository,
	SessionWithUser,
} from "../src/auth/sessionRepository";
import type { User } from "../src/generated/prisma/client";
import { ProfileService } from "../src/profile/profileService";
import { seedDatabase } from "../src/seed";
import { LoginService } from "../src/userLogin/loginService";
import { FakeSessions, noCart, testJwtSecret } from "./helpers";

const key = new TextEncoder().encode(testJwtSecret);

function token(jti: string, role = "admin", expiresIn = "1h") {
	return new SignJWT({ role })
		.setProtectedHeader({ alg: "HS256", typ: "JWT" })
		.setSubject("1")
		.setJti(jti)
		.setIssuer("the-achievers-backend")
		.setAudience("the-achievers-api")
		.setIssuedAt()
		.setExpirationTime(expiresIn)
		.sign(key);
}

function setup() {
	const sessions = new FakeSessions();
	const app = express();
	app.get(
		"/admin",
		createRequireAdmin(testJwtSecret, sessions),
		(_req, res) => {
			res.json({ ok: true });
		},
	);
	app.get("/me", createRequireAuth(testJwtSecret, sessions), (_req, res) => {
		res.json({ ok: true });
	});
	return { app, sessions };
}

afterEach(() => vi.restoreAllMocks());

describe("requireAdmin", () => {
	it("allows users whose database record is an admin", async () => {
		const { app, sessions } = setup();
		const jti = sessions.add(1, { admin: true });
		const res = await request(app)
			.get("/admin")
			.set("Authorization", `Bearer ${await token(jti, "user")}`);
		expect(res.status).toBe(200);
	});

	it("ignores an admin role claim when the database user is not an admin", async () => {
		const { app, sessions } = setup();
		const jti = sessions.add(1);
		const res = await request(app)
			.get("/admin")
			.set("Authorization", `Bearer ${await token(jti, "admin")}`);
		expect(res.status).toBe(403);
	});

	it("rejects missing, malformed and expired tokens with 401", async () => {
		const { app, sessions } = setup();
		expect((await request(app).get("/admin")).status).toBe(401);
		expect(
			(await request(app).get("/admin").set("Authorization", "Bearer junk"))
				.status,
		).toBe(401);
		const expired = await token(
			sessions.add(1, { admin: true }),
			"admin",
			"-10s",
		);
		expect(
			(
				await request(app)
					.get("/admin")
					.set("Authorization", `Bearer ${expired}`)
			).status,
		).toBe(401);
	});

	it.each(["/admin", "/me"])(
		"rejects a JWT signed with the real secret but not issued by login on %s",
		async (path) => {
			const { app } = setup();
			const forged = await token(crypto.randomUUID(), "admin");
			const res = await request(app)
				.get(path)
				.set("Authorization", `Bearer ${forged}`);
			expect(res.status).toBe(401);
		},
	);

	it("rejects a token whose session belongs to another user", async () => {
		const { app, sessions } = setup();
		const jti = sessions.add(2, { admin: true });
		const res = await request(app)
			.get("/admin")
			.set("Authorization", `Bearer ${await token(jti)}`);
		expect(res.status).toBe(401);
	});

	it("passes session lookup failures to the error handler instead of returning 401", async () => {
		const sessions = new FakeSessions();
		vi.spyOn(sessions, "findById").mockRejectedValue(new Error("db down"));
		const app = express();
		app.get("/admin", createRequireAdmin(testJwtSecret, sessions), () => {});
		app.use(
			(
				_error: unknown,
				_req: express.Request,
				res: express.Response,
				_next: express.NextFunction,
			) => {
				res.status(500).end();
			},
		);
		const res = await request(app)
			.get("/admin")
			.set("Authorization", `Bearer ${await token("any-id")}`);
		expect(res.status).toBe(500);
	});
});

describe("seeded admin", () => {
	it("cannot reach admin pages until an operator activates the account", async () => {
		vi.spyOn(console, "log").mockImplementation(() => {});
		const seededPassword = "seeded-admin-password";
		const newPassword = "a-brand-new-admin-password";

		let admin: User | undefined;
		const prisma = {
			user: {
				findUnique: vi.fn().mockResolvedValue(null),
				upsert: vi.fn(async ({ create }) => {
					admin = {
						id: 1,
						phone: null,
						safeWordHint: null,
						safeWordHash: null,
						creditBalancePence: 0,
						mustChangePassword: false,
						createdAt: new Date(),
						...create,
					};
					return admin;
				}),
			},
			admin: { upsert: vi.fn() },
			product: { upsert: vi.fn() },
		};
		await seedDatabase(prisma as never, seededPassword);
		const current = () => {
			if (!admin) throw new Error("admin was not seeded");
			return admin;
		};
		const adminRow = { id: 1, userId: 1, createdAt: new Date() };

		const sessionUsers = new Map<string, number>();
		const sessions: SessionRepository = {
			create: async (id, userId) => {
				sessionUsers.set(id, userId);
			},
			findById: async (id): Promise<SessionWithUser | null> => {
				const userId = sessionUsers.get(id);
				return userId === undefined
					? null
					: {
							id,
							userId,
							createdAt: new Date(),
							user: { ...current(), admin: adminRow },
						};
			},
			delete: async (id) => {
				sessionUsers.delete(id);
			},
		};
		const profileService = new ProfileService({
			findById: async () => ({ ...current(), addresses: [] }),
			update: vi.fn(),
			updatePassword: vi.fn(),
		});
		const deleteProduct = vi.fn().mockResolvedValue(true);
		const app = createApp(
			{ register: vi.fn() },
			{ getAll: vi.fn(), getById: vi.fn(), delete: deleteProduct },
			new LoginService(
				{ findByEmail: async () => ({ ...current(), admin: adminRow }) },
				testJwtSecret,
				sessions,
			),
			noCart,
			testJwtSecret,
			sessions,
			undefined,
			{ service: profileService, jwtSecret: testJwtSecret, sessions },
		);

		const login = await request(app)
			.post("/api/login")
			.send({ email: current().email, password: seededPassword })
			.expect(200);
		expect(login.body.mustChangePassword).toBe(true);
		const auth = `Bearer ${login.body.accessToken}`;

		const blocked = await request(app)
			.delete("/api/products/cue-1")
			.set("Authorization", auth);
		expect(blocked.status).toBe(403);
		expect(blocked.body).toEqual({ error: "Password change required" });
		expect(deleteProduct).not.toHaveBeenCalled();

		// Knowing the seeded password must not be enough to lift the restriction.
		const selfService = await request(app)
			.patch("/api/me/password")
			.set("Authorization", auth)
			.send({ currentPassword: seededPassword, newPassword });
		expect(selfService.status).toBe(403);
		expect(selfService.body).toEqual({
			error: "Admin account must be activated by an operator",
		});
		expect(await argon2.verify(current().passwordHash, seededPassword)).toBe(
			true,
		);
		await request(app)
			.delete("/api/products/cue-1")
			.set("Authorization", auth)
			.expect(403);

		const tx = {
			user: {
				update: vi.fn(async ({ data }) => {
					admin = { ...current(), ...data };
				}),
			},
			session: {
				deleteMany: vi.fn(async () => {
					sessionUsers.clear();
				}),
			},
		};
		const operatorPrisma = {
			user: {
				findUnique: async () => ({ ...current(), admin: adminRow }),
			},
			$transaction: async (fn: (client: typeof tx) => Promise<void>) => fn(tx),
		};
		await expect(
			activateAdmin(operatorPrisma as never, current().email, seededPassword),
		).rejects.toThrow("must differ");
		await activateAdmin(operatorPrisma as never, current().email, newPassword);

		expect(await argon2.verify(current().passwordHash, newPassword)).toBe(true);
		expect(current().mustChangePassword).toBe(false);
		await request(app)
			.delete("/api/products/cue-1")
			.set("Authorization", auth)
			.expect(401);

		const relogin = await request(app)
			.post("/api/login")
			.send({ email: current().email, password: newPassword })
			.expect(200);
		await request(app)
			.delete("/api/products/cue-1")
			.set("Authorization", ["Bearer", relogin.body.accessToken].join(" "))
			.expect(204);
	});
});
