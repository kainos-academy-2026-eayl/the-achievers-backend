import * as argon2 from "argon2";
import type { PrismaClient } from "./generated/prisma/client";

// Knowing the seeded password proves nothing about who is using it, so the
// first-login restriction is lifted only by an operator with database access.
export async function activateAdmin(
	prisma: Pick<PrismaClient, "user" | "$transaction">,
	email: string,
	newPassword: string | undefined,
): Promise<void> {
	if (!newPassword || newPassword.length < 12 || newPassword.length > 128) {
		throw new Error(
			"New admin password must be between 12 and 128 characters long",
		);
	}
	const user = await prisma.user.findUnique({
		where: { email: email.trim().toLowerCase() },
		include: { admin: true },
	});
	if (!user?.admin) {
		throw new Error("No admin account uses that email");
	}
	if (await argon2.verify(user.passwordHash, newPassword)) {
		throw new Error("New admin password must differ from the current one");
	}
	const passwordHash = await argon2.hash(newPassword, {
		type: argon2.argon2id,
	});
	await prisma.$transaction(async (tx) => {
		await tx.user.update({
			where: { id: user.id },
			data: { passwordHash, mustChangePassword: false },
		});
		await tx.session.deleteMany({ where: { userId: user.id } });
	});
}
