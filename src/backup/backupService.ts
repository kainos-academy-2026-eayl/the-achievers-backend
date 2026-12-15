import { BackupError } from "../errors/backupError";
import { Prisma } from "../generated/prisma/client";
import { type BackupFile, decryptBackup, encryptBackup } from "./backupCrypto";
import { parseBackupData } from "./backupData";
import type { BackupRepository, SeededData } from "./backupRepository";

export interface RestoreSummary {
	users: number;
	products: number;
	orders: number;
	reviews: number;
}

export class BackupService {
	constructor(
		private readonly backupRepository: BackupRepository,
		private readonly seeded: SeededData,
	) {}

	async createBackup(
		passphrase: string,
		now = new Date(),
	): Promise<{ filename: string; file: BackupFile }> {
		const data = await this.backupRepository.exportData();
		const plaintext = JSON.stringify({ createdAt: now.toISOString(), data });
		const timestamp = now.toISOString().replace(/[:.]/g, "-");
		return {
			filename: `achievers-backup-${timestamp}.json`,
			file: await encryptBackup(plaintext, passphrase),
		};
	}

	async restoreBackup(
		file: unknown,
		passphrase: string,
	): Promise<RestoreSummary> {
		const plaintext = await decryptBackup(file, passphrase);
		let contents: unknown;
		try {
			contents = JSON.parse(plaintext);
		} catch {
			contents = null;
		}
		const data = parseBackupData(
			typeof contents === "object" && contents !== null && "data" in contents
				? contents.data
				: null,
		);
		if (data === null) {
			throw new BackupError("Backup file is not valid", 400);
		}

		let restored: boolean;
		try {
			restored = await this.backupRepository.restoreIntoFreshDatabase(
				data,
				this.seeded,
			);
		} catch (error) {
			// P2xxx codes are constraint/data errors, e.g. a row that references a
			// missing user; the transaction has already been rolled back.
			if (
				error instanceof Prisma.PrismaClientKnownRequestError &&
				error.code.startsWith("P2")
			) {
				throw new BackupError("Backup data is not consistent", 400);
			}
			throw error;
		}
		if (!restored) {
			throw new BackupError(
				"Restore is only allowed on a freshly seeded database",
				409,
			);
		}
		return {
			users: data.users.length,
			products: data.products.length,
			orders: data.orders.length,
			reviews: data.reviews.length,
		};
	}
}
