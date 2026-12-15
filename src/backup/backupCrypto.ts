import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import * as argon2 from "argon2";
import { BackupError } from "../errors/backupError";

const FORMAT = "the-achievers-backup";
const VERSION = 1;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const TAG_BYTES = 16;
// Binds the header to the ciphertext so the format/version cannot be swapped.
const ASSOCIATED_DATA = Buffer.from(`${FORMAT}:v${VERSION}`);

export interface BackupFile {
	format: typeof FORMAT;
	version: typeof VERSION;
	salt: string;
	iv: string;
	tag: string;
	ciphertext: string;
}

// The cost settings are fixed per format version rather than read from the
// file, so an uploaded file cannot ask the server for an expensive derivation.
function deriveKey(passphrase: string, salt: Buffer): Promise<Buffer> {
	return argon2.hash(passphrase, {
		type: argon2.argon2id,
		raw: true,
		salt,
		hashLength: 32,
		memoryCost: 65_536,
		timeCost: 3,
		parallelism: 1,
	});
}

export async function encryptBackup(
	plaintext: string,
	passphrase: string,
): Promise<BackupFile> {
	const salt = randomBytes(SALT_BYTES);
	const iv = randomBytes(IV_BYTES);
	const cipher = createCipheriv(
		"aes-256-gcm",
		await deriveKey(passphrase, salt),
		iv,
	);
	cipher.setAAD(ASSOCIATED_DATA);
	const ciphertext = Buffer.concat([
		cipher.update(plaintext, "utf8"),
		cipher.final(),
	]);
	return {
		format: FORMAT,
		version: VERSION,
		salt: salt.toString("base64"),
		iv: iv.toString("base64"),
		tag: cipher.getAuthTag().toString("base64"),
		ciphertext: ciphertext.toString("base64"),
	};
}

function readBytes(
	file: Record<string, unknown>,
	field: keyof BackupFile,
	length?: number,
): Buffer {
	const value = file[field];
	const bytes =
		typeof value === "string" ? Buffer.from(value, "base64") : Buffer.alloc(0);
	if (bytes.length === 0 || (length !== undefined && bytes.length !== length)) {
		throw new BackupError("Backup file is not valid", 400);
	}
	return bytes;
}

export async function decryptBackup(
	file: unknown,
	passphrase: string,
): Promise<string> {
	if (
		typeof file !== "object" ||
		file === null ||
		Array.isArray(file) ||
		!("format" in file) ||
		file.format !== FORMAT ||
		!("version" in file) ||
		file.version !== VERSION
	) {
		throw new BackupError("Backup file is not valid", 400);
	}
	const fields = file as Record<string, unknown>;
	const salt = readBytes(fields, "salt", SALT_BYTES);
	const iv = readBytes(fields, "iv", IV_BYTES);
	const tag = readBytes(fields, "tag", TAG_BYTES);
	const ciphertext = readBytes(fields, "ciphertext");

	const decipher = createDecipheriv(
		"aes-256-gcm",
		await deriveKey(passphrase, salt),
		iv,
		{ authTagLength: TAG_BYTES },
	);
	decipher.setAAD(ASSOCIATED_DATA);
	decipher.setAuthTag(tag);
	try {
		return Buffer.concat([
			decipher.update(ciphertext),
			decipher.final(),
		]).toString("utf8");
	} catch {
		// GCM cannot tell a wrong passphrase apart from a modified file.
		throw new BackupError(
			"Backup could not be decrypted. Check the passphrase and file",
			400,
		);
	}
}
