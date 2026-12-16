import "dotenv/config";
import { createApp } from "./app";
import { PrismaSessionRepository } from "./auth/sessionRepository";
import { PrismaBackupRepository } from "./backup/backupRepository";
import { BackupService } from "./backup/backupService";
import { PrismaCartRepository } from "./cart/cartRepository";
import { CartService } from "./cart/cartService";
import { bootstrapDatabase } from "./databaseStartup";
import { PrismaOrderRepository } from "./orders/orderRepository";
import { OrderService } from "./orders/orderService";
import { startOrderStatusWorker } from "./orders/orderStatusWorker";
import { PaymentRepository } from "./payments/paymentRepository";
import { configurePayments } from "./payments/paymentService";
import { createPrismaClient } from "./prismaClient";
import { PrismaProductRepository } from "./products/productRepository";
import { ProductService } from "./products/productService";
import { PrismaProfileRepository } from "./profile/profileRepository";
import { ProfileService } from "./profile/profileService";
import { PrismaResetPassRepository } from "./resetPass/resetPassRepository";
import { ResetPassService } from "./resetPass/resetPassService";
import { PrismaReviewRepository } from "./reviews/reviewRepository";
import { ReviewService } from "./reviews/reviewService";
import { PrismaSafeWordHintRepository } from "./safeWordHint/safeWordHintRepository";
import { SafeWordHintService } from "./safeWordHint/safeWordHintService";
import { seedDatabase, seededAdminEmail, seededProducts } from "./seed";
import { PrismaLoginRepository } from "./userLogin/loginRepository";
import { LoginService } from "./userLogin/loginService";
import { PrismaUserRepository } from "./userRegistration/userRepository";
import { UserService } from "./userRegistration/userService";

const HOST = "0.0.0.0";
const PORT = Number(process.env.PORT ?? "3000");

if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535) {
	throw new Error(`Invalid PORT: ${process.env.PORT}`);
}

if (!process.env.JWT_SECRET) {
	throw new Error("JWT_SECRET environment variable is not set");
}

const prisma = createPrismaClient();
if (process.env.BOOTSTRAP_DATABASE === "true") {
	await bootstrapDatabase(process.env.DATABASE_URL);
	await seedDatabase(prisma, process.env.ADMIN_PASSWORD);
}
const sessionRepository = new PrismaSessionRepository(prisma);
const userService = new UserService(new PrismaUserRepository(prisma));
const productRepository = new PrismaProductRepository(prisma);
const productService = new ProductService(productRepository);
const loginService = new LoginService(
	new PrismaLoginRepository(prisma),
	process.env.JWT_SECRET,
	sessionRepository,
);
const cartService = new CartService(
	new PrismaCartRepository(prisma),
	productRepository,
);
const orderService = new OrderService(new PrismaOrderRepository(prisma));
const payments = configurePayments(new PaymentRepository(prisma));
const app = createApp(
	userService,
	productService,
	loginService,
	cartService,
	process.env.JWT_SECRET,
	sessionRepository,
	process.env.FRONTEND_ORIGIN ?? "http://localhost:8000",
	{
		service: new ProfileService(new PrismaProfileRepository(prisma)),
		jwtSecret: process.env.JWT_SECRET,
		sessions: sessionRepository,
	},
	{
		service: productService,
		jwtSecret: process.env.JWT_SECRET,
		sessions: sessionRepository,
	},
	{
		service: orderService,
		payments,
		jwtSecret: process.env.JWT_SECRET,
		sessions: sessionRepository,
	},
	new SafeWordHintService(new PrismaSafeWordHintRepository(prisma)),
	new ResetPassService(new PrismaResetPassRepository(prisma)),
	{
		service: new ReviewService(new PrismaReviewRepository(prisma)),
		jwtSecret: process.env.JWT_SECRET,
		sessions: sessionRepository,
	},
	{
		service: new BackupService(new PrismaBackupRepository(prisma), {
			adminEmail: seededAdminEmail,
			products: seededProducts,
		}),
		jwtSecret: process.env.JWT_SECRET,
	},
);
const stopOrderStatusWorker = startOrderStatusWorker(orderService);
let recovering = false;
const recovery =
	payments &&
	setInterval(async () => {
		if (recovering) return;
		recovering = true;
		try {
			await payments.recover();
		} catch {
			console.error("Failed to check outstanding Stripe payments");
		} finally {
			recovering = false;
		}
	}, 60_000);

// Keep everything below this comment at the bottom of the file
const server = app.listen(PORT, HOST, () => {
	console.log(`Listening on http://${HOST}:${PORT}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
	process.on(signal, () => {
		stopOrderStatusWorker();
		clearInterval(recovery);
		server.close(() => {
			void prisma
				.$disconnect()
				.then(() => process.exit(0))
				.catch((error: unknown) => {
					console.error("Failed to disconnect Prisma Client", error);
					process.exitCode = 1;
				});
		});
	});
}
