import { randomUUID } from "node:crypto";
import { SignJWT } from "jose";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import type { OrderApiService } from "../src/orders/orderController";
import type { PaymentService } from "../src/payments/paymentService";
import { FakeSessions, noCart, testJwtSecret, testSessions } from "./helpers";

describe("GET /health", () => {
	it("returns a healthy response", async () => {
		const app = createApp(
			{
				register: async () => {
					throw new Error("Registration was not expected in this test");
				},
			},
			{
				getAll: async () => [],
				getById: async () => null,
				delete: async () => false,
			},
			{
				login: async () => {
					throw new Error("Login was not expected in this test");
				},
			},
			noCart,
			testJwtSecret,
			testSessions,
		);

		const response = await request(app).get("/health");

		expect(response.status).toBe(200);
		expect(response.body.status).toBe("UP");
		expect(response.body.time).toEqual(expect.any(String));
	});

	describe("payment routes with session authentication", () => {
		it("requires an active session while preserving the raw webhook body", async () => {
			const sessions = new FakeSessions();
			const sessionId = sessions.add(1);
			const token = await new SignJWT({ role: "user" })
				.setProtectedHeader({ alg: "HS256", typ: "JWT" })
				.setSubject("1")
				.setJti(sessionId)
				.setIssuer("the-achievers-backend")
				.setAudience("the-achievers-api")
				.setIssuedAt()
				.setExpirationTime("1h")
				.sign(new TextEncoder().encode(testJwtSecret));
			const event = { type: "checkout.session.completed" };
			const verify = vi.fn().mockReturnValue(event);
			const handle = vi.fn().mockResolvedValue(undefined);
			const payments = {
				active: vi.fn().mockResolvedValue(null),
				verify,
				handle,
			} as unknown as PaymentService;
			const app = createApp(
				{ register: async () => ({}) as never },
				{
					getAll: async () => [],
					getById: async () => null,
					delete: async () => false,
				},
				{ login: async () => ({}) as never },
				noCart,
				testJwtSecret,
				sessions,
				undefined,
				undefined,
				undefined,
				{
					service: {} as OrderApiService,
					payments,
					jwtSecret: testJwtSecret,
					sessions,
				},
			);
			const authorization = ["Bearer", token].join(" ");
			const cartId = randomUUID();
			await request(app)
				.get("/api/payments/stripe")
				.set("Authorization", authorization)
				.set("X-Cart-Id", cartId)
				.expect(200);
			await sessions.delete(sessionId);
			await request(app)
				.get("/api/payments/stripe")
				.set("Authorization", authorization)
				.set("X-Cart-Id", cartId)
				.expect(401);

			const body = '{"type":"checkout.session.completed"}';
			await request(app)
				.post("/api/payments/stripe/webhook")
				.set("Content-Type", "application/json")
				.set("stripe-signature", "test-signature")
				.send(body)
				.expect(200);
			expect(verify).toHaveBeenCalledWith(Buffer.from(body), "test-signature");
			expect(handle).toHaveBeenCalledWith(event);
		});
	});

	it("sets security headers and hides the framework on API and 404 responses", async () => {
		const app = createApp(
			{ register: async () => ({}) as never },
			{
				getAll: async () => [],
				getById: async () => null,
				delete: async () => false,
			},
			{ login: async () => ({}) as never },
			noCart,
			testJwtSecret,
			testSessions,
		);

		const api = await request(app).get("/api/products");
		const notFound = await request(app).get("/does-not-exist");

		for (const response of [api, notFound]) {
			expect(response.headers["x-powered-by"]).toBeUndefined();
			expect(response.headers["x-content-type-options"]).toBe("nosniff");
			expect(response.headers["strict-transport-security"]).toBeDefined();
			expect(response.headers["content-security-policy"]).toBeDefined();
		}
		expect(api.headers["cache-control"]).toBe("no-store");
	});
});
