import * as argon2 from "argon2";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { seedDatabase } from "../src/seed";

function createPrismaMock() {
	return {
		user: {
			upsert: vi.fn().mockResolvedValue({ id: 7 }),
			findUnique: vi.fn().mockResolvedValue(null),
		},
		admin: { upsert: vi.fn().mockResolvedValue({}) },
		product: { upsert: vi.fn().mockResolvedValue({}) },
	};
}

describe("seedDatabase", () => {
	beforeEach(() => {
		vi.spyOn(console, "log").mockImplementation(() => {});
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("upserts products without touching stock on existing products", async () => {
		const prisma = createPrismaMock();

		await seedDatabase(prisma as never, undefined);

		expect(prisma.product.upsert).toHaveBeenCalled();
		for (const [args] of prisma.product.upsert.mock.calls) {
			expect(args.update).not.toHaveProperty("stock");
			expect(args.create).toHaveProperty("stock");
		}
		expect(prisma.user.upsert).not.toHaveBeenCalled();
		expect(prisma.admin.upsert).not.toHaveBeenCalled();
	});

	it("creates the admin with a hashed password when one is provided", async () => {
		const prisma = createPrismaMock();
		const password = "a-long-admin-password";

		await seedDatabase(prisma as never, password);

		const [userArgs] = prisma.user.upsert.mock.calls[0] ?? [];
		expect(userArgs.where).toEqual({ email: "admin@example.com" });
		expect(userArgs.create.passwordHash).toMatch(/^\$argon2id\$/);
		expect(userArgs.create.mustChangePassword).toBe(true);
		// Re-seeding on boot must not restore the seeded password after it was changed.
		expect(userArgs.update).not.toHaveProperty("passwordHash");
		expect(userArgs.update).not.toHaveProperty("mustChangePassword");
		expect(JSON.stringify(userArgs)).not.toContain(password);
		expect(prisma.admin.upsert).toHaveBeenCalledWith({
			where: { userId: 7 },
			update: {},
			create: { userId: 7 },
		});
	});

	it("makes an existing admin still using the seeded password change it", async () => {
		const prisma = createPrismaMock();
		const password = "a-long-admin-password";
		prisma.user.findUnique.mockResolvedValue({
			passwordHash: await argon2.hash(password),
			admin: { id: 1, userId: 7 },
		});

		await seedDatabase(prisma as never, password);

		const [userArgs] = prisma.user.upsert.mock.calls[0] ?? [];
		expect(userArgs.update).toEqual({
			name: expect.any(String),
			mustChangePassword: true,
		});
	});

	it("leaves an existing admin who changed their password alone", async () => {
		const prisma = createPrismaMock();
		prisma.user.findUnique.mockResolvedValue({
			passwordHash: await argon2.hash("their-own-new-password"),
			admin: { id: 1, userId: 7 },
		});

		await seedDatabase(prisma as never, "a-long-admin-password");

		const [userArgs] = prisma.user.upsert.mock.calls[0] ?? [];
		expect(userArgs.update).toEqual({ name: expect.any(String) });
	});

	it("rejects an admin password that is too short before writing anything", async () => {
		const prisma = createPrismaMock();

		await expect(seedDatabase(prisma as never, "short")).rejects.toThrow(
			"between 12 and 128 characters",
		);
		expect(prisma.user.upsert).not.toHaveBeenCalled();
		expect(prisma.product.upsert).not.toHaveBeenCalled();
	});
});
