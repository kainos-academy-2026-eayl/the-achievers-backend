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
});
