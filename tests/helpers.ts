import { randomUUID } from "node:crypto";
import { vi } from "vitest";
import type {
	SessionRepository,
	SessionWithUser,
} from "../src/auth/sessionRepository";
import type { CartApiService } from "../src/cart/cartController";

export const testJwtSecret = "test-only-secret-not-for-production-123456789";

export const noCart: CartApiService = {
	get: vi.fn(),
	add: vi.fn(),
	setQuantity: vi.fn(),
	remove: vi.fn(),
};

export const emptyProfileFields = {
	phone: null,
	creditBalancePence: 0,
	addressLine1: null,
	addressLine2: null,
	city: null,
	postcode: null,
	mustChangePassword: false,
};

export interface TestSessionUser {
	admin?: boolean;
	mustChangePassword?: boolean;
}

/** In-memory stand-in for the Session table, used by tests that sign their own JWTs. */
export class FakeSessions implements SessionRepository {
	readonly rows = new Map<string, SessionWithUser>();

	async create(id: string, userId: number): Promise<void> {
		this.add(userId, {}, id);
	}

	async findById(id: string): Promise<SessionWithUser | null> {
		return this.rows.get(id) ?? null;
	}

	async delete(id: string): Promise<void> {
		this.rows.delete(id);
	}

	/** Registers a session and returns its id, to be used as the JWT "jti". */
	add(
		userId: number,
		user: TestSessionUser = {},
		id: string = randomUUID(),
	): string {
		const createdAt = new Date();
		this.rows.set(id, {
			id,
			userId,
			createdAt,
			user: {
				id: userId,
				email: `user-${userId}@example.com`,
				name: "Test User",
				passwordHash: "not-a-real-hash",
				safeWordHint: null,
				safeWordHash: null,
				...emptyProfileFields,
				mustChangePassword: user.mustChangePassword ?? false,
				createdAt,
				admin: user.admin ? { id: userId, userId, createdAt } : null,
			},
		});
		return id;
	}
}

export const testSessions = new FakeSessions();
