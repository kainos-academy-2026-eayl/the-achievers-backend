import {
	Prisma,
	type PrismaClient,
	type Product,
} from "../generated/prisma/client";
import type { BackupData } from "./backupData";

export interface SeededData {
	adminEmail: string;
	products: readonly Product[];
}

// Catalogue edits through the admin API are live data too, so every seeded
// product must still exist exactly as seeded, with nothing added.
function catalogueMatchesSeed(
	current: Product[],
	seeded: readonly Product[],
): boolean {
	if (current.length !== seeded.length) return false;
	const byId = new Map(current.map((product) => [product.id, product]));
	return seeded.every((seed) => {
		const product = byId.get(seed.id);
		return (
			product !== undefined &&
			product.name === seed.name &&
			product.description === seed.description &&
			product.category === seed.category &&
			product.pricePence === seed.pricePence &&
			product.rating === seed.rating &&
			product.reviewCount === seed.reviewCount &&
			product.stock === seed.stock
		);
	});
}

export interface BackupRepository {
	exportData(): Promise<BackupData>;
	// Returns false, without changing anything, when the database holds more
	// than the seed data.
	restoreIntoFreshDatabase(
		data: BackupData,
		seeded: SeededData,
	): Promise<boolean>;
}

// Tables with autoincrement keys; their sequences must move past restored ids.
const SEQUENCES = [
	["User", "id"],
	["Admin", "id"],
	["UserAddresses", "addressId"],
	["OrderItem", "id"],
	["Review", "id"],
	["StripePaymentItem", "id"],
] as const;

export class PrismaBackupRepository implements BackupRepository {
	constructor(private readonly prisma: PrismaClient) {}

	async exportData(): Promise<BackupData> {
		// One repeatable-read snapshot keeps the tables consistent with each other.
		return this.prisma.$transaction(
			async (tx) => ({
				users: await tx.user.findMany({ orderBy: { id: "asc" } }),
				admins: await tx.admin.findMany({ orderBy: { id: "asc" } }),
				userAddresses: await tx.userAddresses.findMany({
					orderBy: { addressId: "asc" },
				}),
				products: await tx.product.findMany({ orderBy: { id: "asc" } }),
				carts: await tx.cart.findMany({ orderBy: { id: "asc" } }),
				cartItems: await tx.cartItem.findMany({
					orderBy: [{ cartId: "asc" }, { productId: "asc" }],
				}),
				orders: await tx.order.findMany({ orderBy: { id: "asc" } }),
				orderItems: await tx.orderItem.findMany({ orderBy: { id: "asc" } }),
				reviews: await tx.review.findMany({ orderBy: { id: "asc" } }),
				stripePayments: await tx.stripePayment.findMany({
					orderBy: { id: "asc" },
				}),
				stripePaymentItems: await tx.stripePaymentItem.findMany({
					orderBy: { id: "asc" },
				}),
			}),
			{ isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
		);
	}

	restoreIntoFreshDatabase(
		data: BackupData,
		seeded: SeededData,
	): Promise<boolean> {
		return this.prisma.$transaction(
			async (tx) => {
				// Blocks other writes until commit, so live data cannot appear between
				// the freshness check and the restore.
				await tx.$executeRawUnsafe(
					'LOCK TABLE "User", "Admin", "UserAddresses", "Product", "Cart", "CartItem", "Order", "OrderItem", "Review", "StripePayment", "StripePaymentItem" IN EXCLUSIVE MODE',
				);
				const liveRows =
					(await tx.user.count({
						where: { email: { not: seeded.adminEmail } },
					})) +
					(await tx.userAddresses.count()) +
					(await tx.cart.count()) +
					(await tx.order.count()) +
					(await tx.review.count()) +
					(await tx.stripePayment.count());
				if (
					liveRows > 0 ||
					!catalogueMatchesSeed(await tx.product.findMany(), seeded.products)
				) {
					return false;
				}

				await tx.review.deleteMany();
				await tx.orderItem.deleteMany();
				await tx.order.deleteMany();
				await tx.userAddresses.deleteMany();
				await tx.admin.deleteMany();
				await tx.user.deleteMany();
				await tx.product.deleteMany();

				await tx.user.createMany({ data: data.users });
				await tx.admin.createMany({ data: data.admins });
				await tx.userAddresses.createMany({ data: data.userAddresses });
				await tx.product.createMany({ data: data.products });
				await tx.cart.createMany({ data: data.carts });
				await tx.cartItem.createMany({ data: data.cartItems });
				await tx.order.createMany({ data: data.orders });
				await tx.orderItem.createMany({ data: data.orderItems });
				await tx.review.createMany({ data: data.reviews });
				await tx.stripePayment.createMany({ data: data.stripePayments });
				await tx.stripePaymentItem.createMany({
					data: data.stripePaymentItems,
				});

				for (const [table, column] of SEQUENCES) {
					await tx.$queryRawUnsafe(
						`SELECT setval(pg_get_serial_sequence('"${table}"', '${column}'), COALESCE((SELECT MAX("${column}") FROM "${table}"), 0) + 1, false)`,
					);
				}
				return true;
			},
			{ maxWait: 10_000, timeout: 120_000 },
		);
	}
}
