import express, {
	type NextFunction,
	type Request,
	type RequestHandler,
	type Response,
	Router,
} from "express";
import { getClientIp, writeAuditLog } from "../auditLog";
import { BackupError } from "../errors/backupError";
import { type BackupService, MAX_RESTORE_BYTES } from "./backupService";

export type BackupApiService = Pick<
	BackupService,
	"createBackup" | "restoreBackup"
>;

const PASSPHRASE_MIN = 12;
const PASSPHRASE_MAX = 128;

function readPassphrase(body: unknown, minLength: number): string {
	const passphrase =
		typeof body === "object" && body !== null && "passphrase" in body
			? body.passphrase
			: undefined;
	if (
		typeof passphrase !== "string" ||
		passphrase.length < minLength ||
		passphrase.length > PASSPHRASE_MAX
	) {
		throw new BackupError(
			minLength > 1
				? `Passphrase must be between ${minLength} and ${PASSPHRASE_MAX} characters`
				: "Passphrase is required",
			400,
		);
	}
	return passphrase;
}

function handleBackupErrors(
	error: unknown,
	_req: Request,
	res: Response,
	next: NextFunction,
) {
	if (error instanceof BackupError) {
		res.status(error.status).json({ error: error.message });
		return;
	}
	next(error);
}

// Mounted before the app-wide 10kb JSON parser so restore can accept a whole
// backup file, and the admin check runs before any large body is read.
export function createBackupRouter(
	backupService: BackupApiService,
	requireAdmin: RequestHandler,
): Router {
	const router = Router();
	router.use(requireAdmin);

	router.post("/", express.json({ limit: "10kb" }), async (req, res) => {
		const passphrase = readPassphrase(req.body, PASSPHRASE_MIN);
		const { filename, file } = await backupService.createBackup(passphrase);
		writeAuditLog({
			userId: res.locals.userId,
			action: "backup.download",
			target: `backup:${filename}`,
			ip: getClientIp(req),
		});
		res.status(200).attachment(filename).json(file);
	});

	router.post(
		"/restore",
		express.json({ limit: MAX_RESTORE_BYTES }),
		async (req, res) => {
			const passphrase = readPassphrase(req.body, 1);
			const summary = await backupService.restoreBackup(
				req.body.backup,
				passphrase,
			);
			writeAuditLog({
				userId: res.locals.userId,
				action: "backup.restore",
				target: "database",
				ip: getClientIp(req),
			});
			res.status(200).json({ restored: summary });
		},
	);

	router.use(handleBackupErrors);
	return router;
}
