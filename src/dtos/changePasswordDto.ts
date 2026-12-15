import type { FieldErrors } from "./updateProfileDto";

export interface ChangePasswordDto {
	currentPassword: string;
	newPassword: string;
}

export type ChangePasswordDtoResult =
	| { success: true; data: ChangePasswordDto }
	| { success: false; message: string; fieldErrors: FieldErrors };

export function parseChangePasswordDto(body: unknown): ChangePasswordDtoResult {
	if (typeof body !== "object" || body === null || Array.isArray(body)) {
		return {
			success: false,
			message: "Request body must be a JSON object",
			fieldErrors: {},
		};
	}

	const { currentPassword, newPassword } = body as Record<string, unknown>;
	const fieldErrors: FieldErrors = {};
	if (typeof currentPassword !== "string" || currentPassword.length === 0) {
		fieldErrors.currentPassword = "Enter your current password";
	}
	if (typeof newPassword !== "string" || newPassword.length < 12) {
		fieldErrors.newPassword = "Password must be at least 12 characters long";
	} else if (newPassword.length > 128) {
		fieldErrors.newPassword =
			"Password must be no more than 128 characters long";
	} else if (newPassword === currentPassword) {
		fieldErrors.newPassword =
			"New password must be different from your current password";
	}

	if (Object.keys(fieldErrors).length > 0) {
		return { success: false, message: "Validation failed", fieldErrors };
	}
	return {
		success: true,
		data: {
			currentPassword: currentPassword as string,
			newPassword: newPassword as string,
		},
	};
}
