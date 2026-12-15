import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { noCart, testJwtSecret, testSessions } from "./helpers";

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
