export class BackupError extends Error {
	constructor(
		message: string,
		public readonly status: 400 | 409,
	) {
		super(message);
		this.name = "BackupError";
	}
}
