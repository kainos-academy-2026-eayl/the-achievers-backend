import { randomUUID } from "node:crypto";
import { SignJWT } from "jose";
import Stripe from "stripe";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { PrismaCartRepository } from "../src/cart/cartRepository";
import { CartService } from "../src/cart/cartService";
import { PrismaOrderRepository } from "../src/orders/orderRepository";
import { OrderService } from "../src/orders/orderService";
import { PaymentRepository } from "../src/payments/paymentRepository";
import { PaymentService } from "../src/payments/paymentService";
import { createPrismaClient } from "../src/prismaClient";
import { PrismaProductRepository } from "../src/products/productRepository";
import { ProductService } from "../src/products/productService";
import { testSessions } from "./helpers";

const noRegistration = { register: vi.fn() };
const noLogin = { login: vi.fn() };

const describeWithDatabase = describe.skipIf(!process.env.DATABASE_URL);
const jwtSecret = "orders-integration-test-secret-with-at-least-32-bytes";
const fixturePrefix = `orders-integration-${randomUUID()}`;
const productIds = {
	cue: `${fixturePrefix}-cue`,
	chalk: `${fixturePrefix}-chalk`,
};
const shippingAddress = {
	addressLine1: "1 Cue Street",
	city: "Belfast",
	postcode: "bt1 1aa",
};

describeWithDatabase("orders API with PostgreSQL", () => {
	if (!process.env.DATABASE_URL) return;

	const prisma = createPrismaClient();
	const productRepository = new PrismaProductRepository(prisma);
	const orderService = new OrderService(new PrismaOrderRepository(prisma));
	const stripe = new Stripe("sk_test_fixture");
	const signingSecret = "whsec_fixture";
	const paymentRepository = new PaymentRepository(prisma);
	const payments = new PaymentService(
		paymentRepository,
		stripe,
		signingSecret,
		"http://localhost:8000",
	);
	const sessions = stripe.checkout.sessions;
	vi.spyOn(sessions, "create").mockRejectedValue(
		new Error("Unexpected session creation"),
	);
	vi.spyOn(sessions, "expire").mockRejectedValue(
		new Error("Unexpected session expiry"),
	);
	vi.spyOn(sessions, "retrieve").mockRejectedValue(
		new Error("Unexpected session retrieval"),
	);
	const app = createApp(
		noRegistration,
		new ProductService(productRepository),
		noLogin,
		new CartService(new PrismaCartRepository(prisma), productRepository),
		jwtSecret,
		testSessions,
		undefined,
		undefined,
		undefined,
		{
			service: orderService,
			payments,
			jwtSecret,
			sessions: testSessions,
		},
	);

	const cartIds: string[] = [];
	const userIds: number[] = [];

	function token(userId: number, role: "user" | "admin" = "user") {
		return new SignJWT({ role })
			.setProtectedHeader({ alg: "HS256", typ: "JWT" })
			.setSubject(String(userId))
			.setJti(testSessions.add(userId, { admin: role === "admin" }))
			.setIssuer("the-achievers-backend")
			.setAudience("the-achievers-api")
			.setIssuedAt()
			.setExpirationTime("1h")
			.sign(new TextEncoder().encode(jwtSecret));
	}

	async function createUser() {
		const user = await prisma.user.create({
			data: {
				email: `${fixturePrefix}-${randomUUID()}@example.com`,
				name: "Orders Test",
				passwordHash: "not-a-real-hash",
			},
		});
		userIds.push(user.id);
		return { id: user.id, auth: `Bearer ${await token(user.id)}` };
	}

	async function cartWith(items: Record<string, number>) {
		const cartId = randomUUID();
		cartIds.push(cartId);
		for (const [productId, quantity] of Object.entries(items)) {
			await request(app)
				.post("/api/cart/items")
				.set("X-Cart-Id", cartId)
				.send({ productId, quantity })
				.expect(200);
		}
		return cartId;
	}

	function checkout(
		auth: string,
		cartId: string,
		body: object = { shippingAddress },
	) {
		return request(app)
			.post("/api/orders")
			.set("Authorization", auth)
			.set("X-Cart-Id", cartId)
			.send(body);
	}

	async function stockOf(productId: string) {
		const product = await prisma.product.findUniqueOrThrow({
			where: { id: productId },
		});
		return product.stock;
	}

	beforeAll(async () => {
		await prisma.product.createMany({
			data: [
				{
					id: productIds.cue,
					name: "Orders Test Cue",
					category: "Integration",
					pricePence: 3_000,
					stock: 5,
				},
				{
					id: productIds.chalk,
					name: "Orders Test Chalk",
					category: "Integration",
					pricePence: 250,
					stock: 100,
				},
			],
		});
	});

	afterAll(async () => {
		await prisma.stripePayment.deleteMany({
			where: { userId: { in: userIds } },
		});
		await prisma.order.deleteMany({ where: { userId: { in: userIds } } });
		await prisma.user.deleteMany({ where: { id: { in: userIds } } });
		await prisma.cart.deleteMany({ where: { id: { in: cartIds } } });
		await prisma.product.deleteMany({
			where: { id: { in: Object.values(productIds) } },
		});
		await prisma.$disconnect();
	});

	it("requires login for checkout and order history", async () => {
		const cartId = await cartWith({ [productIds.chalk]: 1 });

		const anonymousCheckout = await request(app)
			.post("/api/orders")
			.set("X-Cart-Id", cartId)
			.send({ shippingAddress });
		const anonymousList = await request(app).get("/api/orders");

		expect(anonymousCheckout.status).toBe(401);
		expect(anonymousList.status).toBe(401);
		expect(await stockOf(productIds.chalk)).toBe(100);
	});

	it("creates an order, deducts stock and empties the cart", async () => {
		const customer = await createUser();
		const cartId = await cartWith({
			[productIds.cue]: 2,
			[productIds.chalk]: 1,
		});

		const response = await checkout(customer.auth, cartId);

		expect(response.status).toBe(201);
		expect(response.body).toEqual({
			id: expect.any(String),
			reference: expect.stringMatching(/^ORD-[A-Z2-9]{8}$/),
			status: "placed",
			paymentMethod: "credit",
			items: [
				{
					productId: productIds.chalk,
					name: "Orders Test Chalk",
					price: 2.5,
					quantity: 1,
				},
				{
					productId: productIds.cue,
					name: "Orders Test Cue",
					price: 30,
					quantity: 2,
				},
			],
			subtotal: 62.5,
			shipping: 4.99,
			total: 67.49,
			shippingAddress: {
				addressLine1: "1 Cue Street",
				addressLine2: null,
				city: "Belfast",
				postcode: "BT1 1AA",
			},
			createdAt: expect.any(String),
		});
		expect(await stockOf(productIds.cue)).toBe(3);
		const buyer = await prisma.user.findUniqueOrThrow({
			where: { id: customer.id },
		});
		expect(buyer.creditBalancePence).toBe(
			10_000_000 - Math.round(response.body.total * 100),
		);
		const cart = await request(app).get("/api/cart").set("X-Cart-Id", cartId);
		expect(cart.body.items).toEqual([]);

		const list = await request(app)
			.get("/api/orders")
			.set("Authorization", customer.auth);
		expect(list.status).toBe(200);
		expect(list.body).toEqual([response.body]);

		const single = await request(app)
			.get(`/api/orders/${response.body.id}`)
			.set("Authorization", customer.auth);
		expect(single.status).toBe(200);
		expect(single.body).toEqual(response.body);
	});

	it("ignores client-supplied prices and charges the database price", async () => {
		const customer = await createUser();
		const cartId = randomUUID();
		cartIds.push(cartId);
		await request(app)
			.post("/api/cart/items")
			.set("X-Cart-Id", cartId)
			.send({ productId: productIds.cue, quantity: 1, price: 0.01 })
			.expect(200);

		const response = await checkout(customer.auth, cartId, {
			shippingAddress,
			items: [{ productId: productIds.cue, quantity: 1, price: 0.01 }],
			price: 0.01,
			subtotal: 0.01,
			shipping: 0,
			total: 0.01,
		});

		expect(response.status).toBe(201);
		expect(response.body.items).toEqual([
			{
				productId: productIds.cue,
				name: "Orders Test Cue",
				price: 30,
				quantity: 1,
			},
		]);
		expect(response.body.subtotal).toBe(30);
		expect(response.body.total).toBe(34.99);

		const stored = await prisma.order.findUniqueOrThrow({
			where: { id: response.body.id },
			include: { items: true },
		});
		expect(stored.subtotalPence).toBe(3_000);
		expect(stored.totalPence).toBe(3_499);
		expect(stored.items.map((item) => item.unitPricePence)).toEqual([3_000]);
		const buyer = await prisma.user.findUniqueOrThrow({
			where: { id: customer.id },
		});
		expect(buyer.creditBalancePence).toBe(10_000_000 - 3_499);
	});

	it("does not let a customer see another customer's order", async () => {
		const owner = await createUser();
		const other = await createUser();
		const order = await checkout(
			owner.auth,
			await cartWith({ [productIds.chalk]: 1 }),
		);

		const response = await request(app)
			.get(`/api/orders/${order.body.id}`)
			.set("Authorization", other.auth);
		const otherList = await request(app)
			.get("/api/orders")
			.set("Authorization", other.auth);

		expect(response.status).toBe(404);
		expect(otherList.body).toEqual([]);
	});

	it("rejects checkout without changing anything when stock is short", async () => {
		const customer = await createUser();
		const cartId = await cartWith({
			[productIds.chalk]: 1,
			[productIds.cue]: 50,
		});
		const chalkBefore = await stockOf(productIds.chalk);
		const cueBefore = await stockOf(productIds.cue);

		const response = await checkout(customer.auth, cartId);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({
			error: "Not enough stock for Orders Test Cue",
		});
		expect(await stockOf(productIds.chalk)).toBe(chalkBefore);
		expect(await stockOf(productIds.cue)).toBe(cueBefore);
		const cart = await request(app).get("/api/cart").set("X-Cart-Id", cartId);
		expect(cart.body.items).toHaveLength(2);
		expect(await prisma.order.count({ where: { userId: customer.id } })).toBe(
			0,
		);
	});

	it("rejects checkout without changing anything when credit is short", async () => {
		const customer = await createUser();
		await prisma.user.update({
			where: { id: customer.id },
			data: { creditBalancePence: 100 },
		});
		const cartId = await cartWith({ [productIds.chalk]: 1 });
		const chalkBefore = await stockOf(productIds.chalk);

		const response = await checkout(customer.auth, cartId);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({ error: "Not enough account credit" });
		expect(await stockOf(productIds.chalk)).toBe(chalkBefore);
		const buyer = await prisma.user.findUniqueOrThrow({
			where: { id: customer.id },
		});
		expect(buyer.creditBalancePence).toBe(100);
		const cart = await request(app).get("/api/cart").set("X-Cart-Id", cartId);
		expect(cart.body.items).toHaveLength(1);
	});

	it("rejects an empty cart and a missing shipping address", async () => {
		const customer = await createUser();

		const empty = await checkout(customer.auth, randomUUID());
		const noAddress = await checkout(
			customer.auth,
			await cartWith({ [productIds.chalk]: 1 }),
			{},
		);

		expect(empty.status).toBe(400);
		expect(empty.body).toEqual({ error: "Cart is empty" });
		expect(noAddress.status).toBe(400);
		expect(noAddress.body.fieldErrors).toEqual({
			shippingAddress: "Enter a shipping address",
		});
	});

	it("lets admins list and view every order, but not customers", async () => {
		const customer = await createUser();
		const order = await checkout(
			customer.auth,
			await cartWith({ [productIds.chalk]: 2 }),
		);
		const adminAuth = `Bearer ${await token(customer.id, "admin")}`;

		const forbidden = await request(app)
			.get("/api/admin/orders")
			.set("Authorization", customer.auth);
		const list = await request(app)
			.get("/api/admin/orders?page=1&pageSize=100")
			.set("Authorization", adminAuth);
		const single = await request(app)
			.get(`/api/admin/orders/${order.body.id}`)
			.set("Authorization", adminAuth);
		const badPage = await request(app)
			.get("/api/admin/orders?pageSize=1000")
			.set("Authorization", adminAuth);

		expect(forbidden.status).toBe(403);
		expect(list.status).toBe(200);
		expect(list.body).toMatchObject({ page: 1, pageSize: 100 });
		expect(list.body.total).toBeGreaterThanOrEqual(1);
		expect(single.status).toBe(200);
		expect(single.body).toEqual({
			...order.body,
			customer: {
				id: customer.id,
				email: expect.any(String),
				name: "Orders Test",
			},
		});
		expect(badPage.status).toBe(400);
	});

	describe("Stripe Checkout", () => {
		const path = "/api/payments/stripe";
		async function start(origin?: string) {
			const customer = await createUser();
			await prisma.user.update({
				where: { id: customer.id },
				data: { creditBalancePence: 0 },
			});
			const cartId = await cartWith({ [productIds.chalk]: 2 });
			const stock = await stockOf(productIds.chalk);
			const sessionId = `cs_test_${randomUUID()}`;
			const create = vi.mocked(sessions.create, { partial: true });
			create.mockResolvedValueOnce({
				id: sessionId,
				url: "https://checkout.stripe.com/c/pay/test",
				expires_at: Math.ceil(Date.now() / 1000) + 1805,
			});
			const checkoutRequest = request(app)
				.post(`${path}/checkout`)
				.set("Authorization", customer.auth)
				.set("X-Cart-Id", cartId);
			if (origin) checkoutRequest.set("Origin", origin);
			await checkoutRequest.send({ shippingAddress }).expect(201);
			const payment = await prisma.stripePayment.findUniqueOrThrow({
				where: { sessionId },
			});
			expect(create).toHaveBeenLastCalledWith(
				expect.objectContaining({
					allowed_payment_method_types: ["card"],
					client_reference_id: payment.id,
					line_items: [
						expect.objectContaining({
							price_data: expect.objectContaining({
								unit_amount: 999,
								currency: "gbp",
							}),
						}),
					],
				}),
				{ idempotencyKey: payment.id },
			);
			expect(await stockOf(productIds.chalk)).toBe(stock - 2);
			const session = {
				id: sessionId,
				client_reference_id: payment.id,
				mode: "payment",
				livemode: false,
				currency: "gbp",
				amount_total: 999,
			} as const;
			return { customer, cartId, stock, session, id: payment.id };
		}

		it.each([
			["http://localhost:4173", "http://localhost:4173"],
			["http://localhost:8000", "http://localhost:8000"],
			["https://other.example", "http://localhost:8000"],
		])(
			"builds Stripe return URLs for the initiating shop %s",
			async (origin, expected) => {
				const { id } = await start(origin);
				const url = `${expected}/checkout/stripe/${id}`;
				expect(sessions.create).toHaveBeenLastCalledWith(
					expect.objectContaining({
						success_url: url,
						cancel_url: `${url}/cancel`,
					}),
					expect.anything(),
				);
			},
		);

		function completed(session: object) {
			const payload = JSON.stringify({
				type: "checkout.session.completed",
				data: {
					object: { ...session, status: "complete", payment_status: "paid" },
				},
			});
			const signature = stripe.webhooks.generateTestHeaderString({
				payload,
				secret: signingSecret,
			});
			return request(app)
				.post(`${path}/webhook`)
				.type("json")
				.set("stripe-signature", signature)
				.send(payload);
		}

		it("places one paid order on concurrent signed callbacks without spending credit or stock twice", async () => {
			const { customer, cartId, stock, session, id } = await start();
			await checkout(customer.auth, cartId).expect(409);
			await request(app).post(`${path}/webhook`).send({}).expect(400);
			await request(app)
				.get(`${path}/status/${id}`)
				.set("Authorization", (await createUser()).auth)
				.expect(404);
			expect(await prisma.order.findUnique({ where: { id } })).toBeNull();
			await Promise.all([
				completed(session).expect(200),
				completed(session).expect(200),
			]);
			await request(app)
				.get(`${path}/status/${id}`)
				.set("Authorization", customer.auth)
				.expect(200, { status: "paid" });
			expect(await prisma.order.findUnique({ where: { id } })).toMatchObject({
				paymentMethod: "stripe",
				totalPence: 999,
			});
			expect(await prisma.cartItem.count({ where: { cartId } })).toBe(0);
			expect(await stockOf(productIds.chalk)).toBe(stock - 2);
			expect(
				(await prisma.user.findUniqueOrThrow({ where: { id: customer.id } }))
					.creditBalancePence,
			).toBe(0);
		});

		it("confirms a paid return before the webhook and ignores the later duplicate", async () => {
			const { customer, session, id, stock } = await start();
			vi.mocked(sessions.retrieve, { partial: true }).mockResolvedValueOnce({
				...session,
				status: "complete",
				payment_status: "paid",
			});
			await request(app)
				.get(`${path}/status/${id}`)
				.set("Authorization", customer.auth)
				.expect(200, { status: "paid" });
			await completed(session).expect(200);
			expect(await prisma.order.count({ where: { userId: customer.id } })).toBe(
				1,
			);
			expect(await stockOf(productIds.chalk)).toBe(stock - 2);
		});

		it("keeps an open Stripe session pending when the customer returns", async () => {
			const { customer, session, id } = await start();
			vi.mocked(sessions.retrieve, { partial: true }).mockResolvedValueOnce({
				...session,
				status: "open",
				payment_status: "unpaid",
			});
			await request(app)
				.get(`${path}/status/${id}`)
				.set("Authorization", customer.auth)
				.expect(200, { status: "pending" });
			expect(await prisma.order.count({ where: { userId: customer.id } })).toBe(
				0,
			);
		});

		it("cancels once after Stripe confirms expiration and preserves cart contents", async () => {
			const { customer, cartId, stock, session, id } = await start();
			vi.mocked(sessions.expire, { partial: true }).mockResolvedValueOnce({
				...session,
				status: "expired",
				payment_status: "unpaid",
			});
			for (let i = 0; i < 2; i++) {
				await request(app)
					.post(`${path}/cancel/${id}`)
					.set("Authorization", customer.auth)
					.expect(200, { status: "cancelled" });
			}
			expect(await stockOf(productIds.chalk)).toBe(stock);
			expect(await prisma.cartItem.count({ where: { cartId } })).toBe(1);
		});

		it("checks Stripe before releasing overdue stock if the webhook did not arrive", async () => {
			const { session, id, stock } = await start();
			await prisma.stripePayment.update({
				where: { id },
				data: { expiresAt: new Date(0) },
			});
			vi.mocked(sessions.retrieve, { partial: true }).mockResolvedValueOnce({
				...session,
				status: "expired",
				payment_status: "unpaid",
			});
			const overdue = await paymentRepository.overdue();
			expect(overdue.some((payment) => payment.id === id)).toBe(true);
			vi.spyOn(paymentRepository, "overdue").mockResolvedValueOnce(
				overdue.filter((payment) => payment.id === id),
			);
			await payments.recover();
			expect(await stockOf(productIds.chalk)).toBe(stock);
			expect(
				await prisma.stripePayment.findUnique({ where: { id } }),
			).toMatchObject({ status: "expired" });
		});
	});

	it("persists delivered status for orders at least 5 minutes old", async () => {
		const customer = await createUser();
		const old = await checkout(
			customer.auth,
			await cartWith({ [productIds.chalk]: 1 }),
		);
		const recent = await checkout(
			customer.auth,
			await cartWith({ [productIds.chalk]: 1 }),
		);
		await prisma.order.update({
			where: { id: old.body.id },
			data: { createdAt: new Date(Date.now() - 6 * 60 * 1000) },
		});
		await prisma.order.update({
			where: { id: recent.body.id },
			data: { createdAt: new Date(Date.now() - 4 * 60 * 1000) },
		});
		expect(await orderService.markDueOrdersDelivered()).toBeGreaterThanOrEqual(
			1,
		);

		const [oldStored, recentStored] = await Promise.all([
			prisma.order.findUniqueOrThrow({
				where: { id: old.body.id },
				select: { status: true },
			}),
			prisma.order.findUniqueOrThrow({
				where: { id: recent.body.id },
				select: { status: true },
			}),
		]);
		expect(oldStored.status).toBe("delivered");
		expect(recentStored.status).toBe("placed");

		const statusOf = async (id: string) =>
			(
				await request(app)
					.get(`/api/orders/${id}`)
					.set("Authorization", customer.auth)
					.expect(200)
			).body.status;
		expect(await statusOf(old.body.id)).toBe("delivered");
		expect(await statusOf(recent.body.id)).toBe("placed");
	});
});
