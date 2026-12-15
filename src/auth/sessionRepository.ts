import type {
	Admin,
	PrismaClient,
	Session,
	User,
} from "../generated/prisma/client";

export type SessionWithUser = Session & {
	user: User & { admin: Admin | null };
};

export interface SessionRepository {
	create(id: string, userId: number): Promise<void>;
	findById(id: string): Promise<SessionWithUser | null>;
	delete(id: string): Promise<void>;
}

export class PrismaSessionRepository implements SessionRepository {
	constructor(private readonly prisma: PrismaClient) {}

	async create(id: string, userId: number): Promise<void> {
		await this.prisma.session.create({ data: { id, userId } });
	}

	async findById(id: string): Promise<SessionWithUser | null> {
		return this.prisma.session.findUnique({
			where: { id },
			include: { user: { include: { admin: true } } },
		});
	}

	async delete(id: string): Promise<void> {
		// deleteMany does not throw when the session is already gone.
		await this.prisma.session.deleteMany({ where: { id } });
	}
}
