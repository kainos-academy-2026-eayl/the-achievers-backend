import { type RequestHandler, Router } from "express";
import { parseCartId } from "../dtos/cartDto";
import { parseCheckoutDto, parseOrderId } from "../dtos/orderDto";
import { handleOrderErrors } from "../orders/orderController";
import type { PaymentService } from "./paymentService";

export function webhook(service: PaymentService): RequestHandler {
	return async (req, res) => {
		let event: ReturnType<PaymentService["verify"]>;
		try {
			event = service.verify(req.body, req.get("stripe-signature") ?? "");
		} catch {
			res.status(400).json({ error: "Invalid Stripe webhook" });
			return;
		}
		await service.handle(event);
		res.sendStatus(200);
	};
}

export function createPaymentRouter(
	service: PaymentService | undefined,
	requireAuth: RequestHandler,
) {
	const router = Router();
	router.use(requireAuth, (_req, res, next) => {
		res.set("Cache-Control", "no-store");
		next();
	});
	router.get("/", async (req, res) => {
		const active = await service?.active(
			res.locals.userId,
			parseCartId(req.get("X-Cart-Id")),
		);
		res.json({ enabled: !!service, pendingId: active?.id ?? null });
	});
	if (!service) {
		router.use((_req, res) =>
			res.status(503).json({ error: "Card payments are unavailable." }),
		);
		return router;
	}
	router.post("/checkout", async (req, res) => {
		const cartId = parseCartId(req.get("X-Cart-Id"));
		const parsed = parseCheckoutDto(req.body);
		if (!parsed.success) {
			res
				.status(400)
				.json({ error: parsed.message, fieldErrors: parsed.fieldErrors });
			return;
		}
		res
			.status(201)
			.json(
				await service.checkout(
					res.locals.userId,
					cartId,
					parsed.data.shippingAddress,
					req.get("Origin"),
				),
			);
	});
	router.get("/status/:id", async (req, res) => {
		res.json(
			await service.status(res.locals.userId, parseOrderId(req.params.id)),
		);
	});
	router.post("/cancel/:id", async (req, res) => {
		res.json(
			await service.cancel(res.locals.userId, parseOrderId(req.params.id)),
		);
	});
	router.use(handleOrderErrors);
	return router;
}
