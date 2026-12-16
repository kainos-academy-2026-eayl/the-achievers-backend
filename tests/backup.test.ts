import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { SignJWT } from "jose";
import { Client } from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import type { BackupApiService } from "../src/backup/backupController";
import { parseBackupData } from "../src/backup/backupData";
import { PrismaBackupRepository } from "../src/backup/backupRepository";
import { BackupService } from "../src/backup/backupService";
import { PrismaClient } from "../src/generated/prisma/client";
import { PaymentRepository } from "../src/payments/paymentRepository";
import { seedDatabase, seededAdminEmail, seededProducts } from "../src/seed";
import { PrismaPg } from "@prisma/adapter-pg";
import { noCart, testJwtSecret, testSessions } from "./helpers";

const passphrase = "correct horse battery staple";

function token(
	role: "admin" | "user",
	sessionUser = { admin: role === "admin", mustChangePassword: false },
) {
	return new SignJWT({ role })
		.setProtectedHeader({ alg: "HS256", typ: "JWT" })
		.setSubject("1")
		.setJti(testSessions.add(1, sessionUser))
		.setIssuer("the-achievers-backend")
		.setAudience("the-achievers-api")
		.setIssuedAt()
		.setExpirationTime("1h")
		.sign(new TextEncoder().encode(testJwtSecret));
}

function appWith(service: BackupApiService) {
	return createApp(
		{ register: vi.fn() },
		{ getAll: vi.fn(), getById: vi.fn(), delete: vi.fn() },
		{ login: vi.fn() },
		noCart,
		testJwtSecret,
		testSessions,
		undefined,
		undefined,
		undefined,
		undefined,
		undefined,
		undefined,
		undefined,
		{ service, jwtSecret: testJwtSecret },
	);
}

describe("backup API access", () => {
	it.each([
		[{ admin: false, mustChangePassword: false }, 403],
		[{ admin: true, mustChangePassword: true }, 403],
	])(
		"checks the session's admin and password-change status",
		async (sessionUser, status) => {
			const service = { createBackup: vi.fn(), restoreBackup: vi.fn() };
			const app = appWith(service);
			const auth = "Bearer " + (await token("admin", sessionUser));

			await request(app)
				.post("/api/admin/backup")
				.set("Authorization", auth)
				.send({ passphrase })
				.expect(status);
			await request(app)
				.post("/api/admin/backup/restore")
				.set("Authorization", auth)
				.send({ passphrase, backup: {} })
				.expect(status);
			expect(service.createBackup).not.toHaveBeenCalled();
			expect(service.restoreBackup).not.toHaveBeenCalled();
		},
	);

	it("returns 403 to non-admins for download and restore without touching data", async () => {
		const service = { createBackup: vi.fn(), restoreBackup: vi.fn() };
		const app = appWith(service);
		const auth = `Bearer ${await token("user")}`;

		await request(app)
			.post("/api/admin/backup")
			.set("Authorization", auth)
			.send({ passphrase })
			.expect(403);
		await request(app)
			.post("/api/admin/backup/restore")
			.set("Authorization", auth)
			.send({ passphrase, backup: {} })
			.expect(403);

		expect(service.createBackup).not.toHaveBeenCalled();
		expect(service.restoreBackup).not.toHaveBeenCalled();
	});

	it("refuses to download a backup that would be too large to restore", async () => {
		const emptyData = {
			users: [],
			admins: [],
			userAddresses: [],
			products: [],
			carts: [],
			cartItems: [],
			orders: [],
			orderItems: [],
			reviews: [],
			stripePayments: [],
			stripePaymentItems: [],
		};
		const restoreIntoFreshDatabase = vi.fn();
		const app = appWith(
			new BackupService(
				{ exportData: async () => emptyData, restoreIntoFreshDatabase },
				{ adminEmail: seededAdminEmail, products: seededProducts },
				1_100,
			),
		);

		const response = await request(app)
			.post("/api/admin/backup")
			.set("Authorization", `Bearer ${await token("admin")}`)
			.send({ passphrase })
			.expect(422);

		expect(response.body).toEqual({
			error:
				"The database is too large to back up within the restore size limit",
		});
		expect(response.headers["content-disposition"]).toBeUndefined();
	});
});

describe("backup data", () => {
	it("accepts legacy orders and rejects incomplete new backup formats", () => {
		const order = {
			id: "order",
			reference: "ref",
			userId: 1,
			status: "placed",
			subtotalPence: 100,
			shippingPence: 0,
			totalPence: 100,
			addressLine1: "1 Street",
			addressLine2: null,
			city: "Belfast",
			postcode: "BT1",
			createdAt: new Date().toISOString(),
		};
		const data = {
			users: [],
			admins: [],
			userAddresses: [],
			products: [],
			orders: [order],
			orderItems: [],
			reviews: [],
		};
		expect(parseBackupData(data)?.orders[0]?.paymentMethod).toBe("credit");
		expect(parseBackupData({ ...data, carts: [] })).toBeNull();
		expect(
			parseBackupData({
				...data,
				orders: [{ ...order, paymentMethod: "stripe" }],
				carts: [],
				cartItems: [],
				stripePayments: [],
				stripePaymentItems: [],
			})?.orders[0]?.paymentMethod,
		).toBe("stripe");
	});

	it("preserves and validates the password-change requirement", () => {
		const user = {
			id: 1,
			email: "user@example.com",
			name: "User",
			passwordHash: "hash",
			phone: null,
			safeWordHint: null,
			safeWordHash: null,
			creditBalancePence: 0,
			mustChangePassword: true,
			createdAt: new Date().toISOString(),
		};
		const data = {
			users: [user],
			admins: [],
			userAddresses: [],
			products: [],
			orders: [],
			orderItems: [],
			reviews: [],
		};
		expect(parseBackupData(data)?.users[0]?.mustChangePassword).toBe(true);
		expect(
			parseBackupData({
				...data,
				users: [{ ...user, mustChangePassword: "false" }],
			}),
		).toBeNull();
	});
});

const describeWithDatabase = describe.skipIf(!process.env.DATABASE_URL);

// Restore wipes tables, so these tests run in a throwaway database rather
// than the shared development one.
describeWithDatabase("backup and restore with PostgreSQL", () => {
	if (!process.env.DATABASE_URL) return;

	const adminUrl = new URL(process.env.DATABASE_URL);
	const databaseName = `backup_test_${randomUUID().replaceAll("-", "")}`;
	const testUrl = new URL(adminUrl);
	testUrl.pathname = `/${databaseName}`;
	const seedPassword = "backup-test-admin-password";

	let prisma: PrismaClient;
	let app: ReturnType<typeof createApp>;
	let auditLog: { mock: { calls: unknown[][] } };

	async function withAdminClient(query: string) {
		const client = new Client({ connectionString: adminUrl.toString() });
		await client.connect();
		try {
			await client.query(query);
		} finally {
			await client.end();
		}
	}

	async function wipeAndReseed() {
		await prisma.$executeRawUnsafe(
			'TRUNCATE "Review", "OrderItem", "Order", "UserAddresses", "Admin", "User", "CartItem", "Cart", "Product" RESTART IDENTITY CASCADE',
		);
		await seedDatabase(prisma, seedPassword);
	}

	async function addLiveData() {
		const user = await prisma.user.create({
			data: {
				email: "shopper@example.com",
				name: "Shopper",
				passwordHash: "$argon2id$fake-hash",
				phone: "07700900000",
				safeWordHint: "pet",
				safeWordHash: "$argon2id$fake-safe-word",
				creditBalancePence: 4_321,
				addresses: {
					create: {
						addressType: "home",
						addressLine1: "1 Cue St",
						city: "Belfast",
					},
				},
			},
		});
		await prisma.product.create({
			data: {
				id: "admin-added-product",
				name: "Admin Added",
				category: "Extras",
				pricePence: 999,
				rating: 3.5,
				stock: 4,
			},
		});
		const orderId = randomUUID();
		await prisma.order.create({
			data: {
				id: orderId,
				reference: "ORD-BACKUP-1",
				userId: user.id,
				status: "shipped",
				paymentMethod: "stripe",
				subtotalPence: 2_998,
				shippingPence: 0,
				totalPence: 2_998,
				addressLine1: "1 Cue St",
				city: "Belfast",
				postcode: "BT1 1AA",
				items: {
					create: [
						{
							productId: "admin-added-product",
							productName: "Admin Added",
							unitPricePence: 999,
							quantity: 2,
						},
						{
							productId: null,
							productName: "Deleted product",
							unitPricePence: 1_000,
							quantity: 1,
						},
					],
				},
			},
		});
		await prisma.review.create({
			data: {
				userId: user.id,
				productId: "admin-added-product",
				orderId,
				rating: 5,
				comment: "Great",
			},
		});
		const cartId = randomUUID();
		await prisma.cart.create({
			data: {
				id: cartId,
				items: { create: { productId: "admin-added-product", quantity: 1 } },
			},
		});
		await prisma.stripePayment.create({
			data: {
				id: randomUUID(),
				userId: user.id,
				cartId,
				sessionId: "test-session",
				status: "pending",
				expiresAt: new Date("2030-01-01T00:00:00.000Z"),
				subtotalPence: 999,
				shippingPence: 0,
				totalPence: 999,
				addressLine1: "1 Cue St",
				city: "Belfast",
				postcode: "BT1 1AA",
				items: {
					create: {
						productId: "admin-added-product",
						productName: "Admin Added",
						unitPricePence: 999,
						quantity: 1,
					},
				},
			},
		});
	}

	async function download() {
		const response = await request(app)
			.post("/api/admin/backup")
			.set("Authorization", `Bearer ${await token("admin")}`)
			.send({ passphrase })
			.expect(200);
		return response;
	}

	async function restore(backup: unknown, phrase = passphrase) {
		return request(app)
			.post("/api/admin/backup/restore")
			.set("Authorization", `Bearer ${await token("admin")}`)
			.send({ passphrase: phrase, backup });
	}

	beforeAll(async () => {
		await withAdminClient(`CREATE DATABASE "${databaseName}"`);
		await promisify(execFile)(
			process.execPath,
			["node_modules/prisma/build/index.js", "migrate", "deploy"],
			{ env: { ...process.env, DATABASE_URL: testUrl.toString() } },
		);
		prisma = new PrismaClient({
			adapter: new PrismaPg({ connectionString: testUrl.toString() }),
		});
		app = appWith(
			new BackupService(new PrismaBackupRepository(prisma), {
				adminEmail: seededAdminEmail,
				products: seededProducts,
			}),
		);
		auditLog = vi.spyOn(console, "log").mockImplementation(() => {});
	}, 120_000);

	afterAll(async () => {
		vi.restoreAllMocks();
		await prisma?.$disconnect();
		await withAdminClient(
			`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`,
		);
	}, 60_000);

	it("backs up, wipes, restores and gets the same data back", async () => {
		await wipeAndReseed();
		await addLiveData();
		const repository = new PrismaBackupRepository(prisma);
		const before = await repository.exportData();

		const response = await download();
		expect(response.headers["content-disposition"]).toMatch(
			/attachment; filename="achievers-backup-.+\.json"/,
		);
		// Password hashes must not be readable from the file without the passphrase.
		expect(response.text).not.toContain("fake-hash");
		expect(response.text).not.toContain("shopper@example.com");

		await wipeAndReseed();
		expect(
			await prisma.user.count({ where: { email: "shopper@example.com" } }),
		).toBe(0);

		const restored = await restore(response.body);
		expect(restored.status).toBe(200);
		expect(restored.body).toEqual({
			restored: { users: 2, products: 15, orders: 1, reviews: 1 },
		});
		expect(await repository.exportData()).toEqual(before);

		const payment = before.stripePayments[0];
		expect(payment).toBeDefined();
		if (!payment) throw new Error("Missing payment fixture");
		const payments = new PaymentRepository(prisma);
		await payments.finish(payment.id, payment.sessionId, "paid");
		await payments.finish(payment.id, payment.sessionId, "paid");
		expect(await prisma.order.count({ where: { id: payment.id } })).toBe(1);
		expect(
			await prisma.cartItem.count({ where: { cartId: payment.cartId } }),
		).toBe(0);

		// Sequences continue after restored ids, so new rows don't collide.
		await prisma.user.create({
			data: { email: "new@example.com", name: "New", passwordHash: "x" },
		});

		const actions = auditLog.mock.calls
			.map(([line]) => {
				try {
					return JSON.parse(String(line)).action;
				} catch {
					return undefined;
				}
			})
			.filter(Boolean);
		expect(actions).toEqual(
			expect.arrayContaining(["backup.download", "backup.restore"]),
		);
	});

	it("refuses to restore over a database that already has real data", async () => {
		await wipeAndReseed();
		const { body: backup } = await download();
		await addLiveData();
		const before = await new PrismaBackupRepository(prisma).exportData();

		const response = await restore(backup);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({
			error: "Restore is only allowed on a freshly seeded database",
		});
		expect(await new PrismaBackupRepository(prisma).exportData()).toEqual(
			before,
		);
	});

	it.each([
		[
			"a seeded product's price is edited",
			() =>
				prisma.product.update({
					where: { id: "calluminator" },
					data: { pricePence: 1 },
				}),
		],
		[
			"a seeded product's stock changes",
			() =>
				prisma.product.update({
					where: { id: "calluminator" },
					data: { stock: { decrement: 1 } },
				}),
		],
		[
			"a seeded product is deleted",
			() => prisma.product.delete({ where: { id: "triangle-rack" } }),
		],
	])("refuses to restore when %s", async (_case, changeCatalogue) => {
		await wipeAndReseed();
		const { body: backup } = await download();
		await changeCatalogue();
		const before = await new PrismaBackupRepository(prisma).exportData();

		const response = await restore(backup);

		expect(response.status).toBe(409);
		expect(await new PrismaBackupRepository(prisma).exportData()).toEqual(
			before,
		);
	});

	it("rejects a wrong passphrase without changing the database", async () => {
		await wipeAndReseed();
		const { body: backup } = await download();

		const response = await restore(backup, "not the right passphrase");

		expect(response.status).toBe(400);
		expect(await prisma.user.count()).toBe(1);
	});
});
