import type { AddressDto } from "../dtos/updateProfileDto";
import type { PrismaClient } from "../generated/prisma/client";
import { PrismaOrderRepository } from "../orders/orderRepository";
import { generateReference, reserveCart } from "../orders/orderService";

export class PaymentRepository {
	constructor(private readonly prisma: PrismaClient) {}

	reserve(userId: number, cartId: string, address: AddressDto) {
		return this.prisma.$transaction(async (tx) => {
			const { items, ...snapshot } = await reserveCart(
				new PrismaOrderRepository(tx),
				userId,
				cartId,
				address,
			);
			return tx.stripePayment.create({
				data: {
					...snapshot,
					cartId,
					// Recover interrupted attempts that never published a Checkout URL.
					expiresAt: new Date(Date.now() + 60_000),
					items: { create: items },
				},
			});
		});
	}

	async attach(id: string, sessionId: string, expiresAt: Date) {
		await this.prisma.stripePayment.update({
			where: { id, status: "pending", AND: { sessionId: null } },
			data: { sessionId, expiresAt },
		});
	}

	active(userId: number, cartId: string) {
		return this.prisma.stripePayment.findFirst({
			where: { userId, cartId, status: "pending" },
			select: { id: true },
		});
	}

	find(id: string, userId?: number) {
		return this.prisma.stripePayment.findUnique({
			where: userId === undefined ? { id } : { id, userId },
		});
	}

	overdue() {
		return this.prisma.stripePayment.findMany({
			where: { status: "pending", expiresAt: { lte: new Date() } },
			orderBy: { expiresAt: "asc" },
			take: 50,
		});
	}

	finish(
		id: string,
		sessionId: string | null,
		status: "paid" | "cancelled" | "expired",
	) {
		return this.prisma.$transaction(async (tx) => {
			// Only one webhook, cancellation or recovery attempt may consume the reservation.
			const claimed = await tx.stripePayment.updateMany({
				where: { id, sessionId, status: "pending" },
				data: { status },
			});
			if (!claimed.count) return;
			const payment = await tx.stripePayment.findUniqueOrThrow({
				where: { id },
				include: { items: { orderBy: { productId: "asc" } } },
			});
			if (status !== "paid") {
				for (const { productId, quantity } of payment.items) {
					if (productId !== null) {
						await tx.product.updateMany({
							where: { id: productId },
							data: { stock: { increment: quantity } },
						});
					}
				}
				return;
			}
			const orders = new PrismaOrderRepository(tx);
			await orders.create({
				id,
				userId: payment.userId,
				paymentMethod: "stripe",
				reference: generateReference(),
				subtotalPence: payment.subtotalPence,
				shippingPence: payment.shippingPence,
				totalPence: payment.totalPence,
				addressLine1: payment.addressLine1,
				addressLine2: payment.addressLine2,
				city: payment.city,
				postcode: payment.postcode,
				items: payment.items.map(
					({ productId, productName, unitPricePence, quantity }) => ({
						productId,
						productName,
						unitPricePence,
						quantity,
					}),
				),
			});
			await orders.clearCart(payment.cartId);
		});
	}
}
