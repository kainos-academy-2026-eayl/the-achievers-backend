import Stripe from "stripe";
import type { AddressDto } from "../dtos/updateProfileDto";
import { OrderError } from "../errors/orderError";
import type { StripePayment } from "../generated/prisma/client";
import type { PaymentRepository } from "./paymentRepository";

// The local preview and dev server have independent in-memory logins.
const localShops = new Set(["http://localhost:8000", "http://localhost:4173"]);

type Payments = Pick<
	PaymentRepository,
	"reserve" | "attach" | "active" | "find" | "overdue" | "finish"
>;

export class PaymentService {
	constructor(
		private readonly payments: Payments,
		private readonly stripe: Stripe,
		private readonly webhookSecret: string,
		private readonly origin: string,
	) {}

	active(userId: number, cartId: string) {
		return this.payments.active(userId, cartId);
	}

	async checkout(
		userId: number,
		cartId: string,
		address: AddressDto,
		shopOrigin?: string,
	) {
		const payment = await this.payments.reserve(userId, cartId, address);
		const returnOrigin =
			localShops.has(this.origin) && shopOrigin && localShops.has(shopOrigin)
				? shopOrigin
				: this.origin;
		const returnUrl = `${returnOrigin}/checkout/stripe/${payment.id}`;
		try {
			const session = await this.stripe.checkout.sessions.create(
				{
					mode: "payment",
					allowed_payment_method_types: ["card"],
					client_reference_id: payment.id,
					// Stripe requires at least 30 minutes from the time it receives the request.
					expires_at: Math.ceil(Date.now() / 1000) + 1805,
					success_url: returnUrl,
					cancel_url: `${returnUrl}/cancel`,
					line_items: [
						{
							quantity: 1,
							price_data: {
								currency: "gbp",
								unit_amount: payment.totalPence,
								product_data: { name: "Cue Corner order (including shipping)" },
							},
						},
					],
				},
				{ idempotencyKey: payment.id },
			);
			if (!session.url) throw new Error("Missing Stripe Checkout URL");
			await this.payments.attach(
				payment.id,
				session.id,
				new Date(session.expires_at * 1000),
			);
			return { url: session.url };
		} catch (error) {
			// Never publish a URL for an unbound session.
			await this.payments.finish(payment.id, null, "cancelled");
			throw error;
		}
	}

	private async owned(userId: number, id: string) {
		const payment = await this.payments.find(id, userId);
		if (!payment) throw new OrderError("Payment not found", 404);
		return payment;
	}

	async status(userId: number, id: string) {
		const payment = await this.owned(userId, id);
		// The customer may return before Stripe delivers the webhook.
		if (payment.status === "pending" && payment.sessionId) {
			const session = await this.stripe.checkout.sessions.retrieve(
				payment.sessionId,
			);
			await this.reconcile(payment, session);
			return { status: (await this.owned(userId, id)).status };
		}
		return { status: payment.status };
	}

	async cancel(userId: number, id: string) {
		const payment = await this.owned(userId, id);
		if (payment.status === "pending" && payment.sessionId) {
			let session: Stripe.Checkout.Session;
			try {
				session = await this.stripe.checkout.sessions.expire(payment.sessionId);
			} catch (error) {
				// A payment may complete just before the expiration request.
				session = await this.stripe.checkout.sessions.retrieve(
					payment.sessionId,
				);
				if (session.status === "open") throw error;
			}
			await this.reconcile(payment, session, true);
		}
		return this.status(userId, id);
	}

	verify(body: Buffer, signature: string) {
		return this.stripe.webhooks.constructEvent(
			body,
			signature,
			this.webhookSecret,
		);
	}

	async handle(event: Stripe.Event) {
		if (
			event.type !== "checkout.session.completed" &&
			event.type !== "checkout.session.expired"
		)
			return;
		const session = event.data.object;
		if (
			!session.client_reference_id ||
			!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(
				session.client_reference_id,
			)
		)
			return;
		const payment = await this.payments.find(session.client_reference_id);
		if (payment?.status === "pending" && payment.sessionId === session.id) {
			await this.reconcile(payment, session);
		}
	}

	private async reconcile(
		payment: StripePayment,
		session: Stripe.Checkout.Session,
		cancelling = false,
	) {
		if (
			session.id !== payment.sessionId ||
			session.client_reference_id !== payment.id ||
			session.mode !== "payment" ||
			session.livemode ||
			session.currency !== "gbp" ||
			session.amount_total !== payment.totalPence
		) {
			throw new Error("Stripe session does not match the reserved purchase");
		}
		if (session.status === "complete" && session.payment_status === "paid") {
			await this.payments.finish(payment.id, session.id, "paid");
		} else if (
			session.status === "expired" &&
			session.payment_status === "unpaid"
		) {
			await this.payments.finish(
				payment.id,
				session.id,
				cancelling ? "cancelled" : "expired",
			);
		}
	}

	async recover() {
		for (const payment of await this.payments.overdue()) {
			try {
				if (payment.sessionId) {
					await this.reconcile(
						payment,
						await this.stripe.checkout.sessions.retrieve(payment.sessionId),
					);
				} else {
					await this.payments.finish(payment.id, null, "expired");
				}
			} catch {
				console.error("Could not reconcile Stripe payment", payment.id);
			}
		}
	}
}

export function configurePayments(repository: PaymentRepository) {
	const {
		STRIPE_SECRET_KEY: key,
		STRIPE_WEBHOOK_SECRET: signingSecret,
		FRONTEND_URL: url,
	} = process.env;
	if (!key && !signingSecret) return undefined;
	if (
		!key?.startsWith("sk_test_") ||
		!signingSecret?.startsWith("whsec_") ||
		!url
	) {
		throw new Error(
			"Configure Stripe sandbox credentials, webhook signing secret and FRONTEND_URL together.",
		);
	}
	const origin = new URL(url);
	if (!["http:", "https:"].includes(origin.protocol))
		throw new Error("Invalid FRONTEND_URL");
	return new PaymentService(
		repository,
		new Stripe(key, { timeout: 5000, maxNetworkRetries: 0 }),
		signingSecret,
		origin.origin,
	);
}
