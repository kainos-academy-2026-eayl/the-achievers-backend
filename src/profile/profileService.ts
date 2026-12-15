import * as argon2 from "argon2";
import type { ChangePasswordDto } from "../dtos/changePasswordDto";
import type { UpdateProfileDto } from "../dtos/updateProfileDto";
import { AdminActivationRequiredError } from "../errors/adminActivationRequiredError";
import { CurrentPasswordError } from "../errors/currentPasswordError";
import { ProfileNotFoundError } from "../errors/profileNotFoundError";
import type { ProfileRepository, ProfileUser } from "./profileRepository";

type PasswordVerifier = (hash: string, password: string) => Promise<boolean>;
type PasswordHasher = (password: string) => Promise<string>;

export class ProfileService {
	constructor(
		private readonly profileRepository: ProfileRepository,
		private readonly verifyPassword: PasswordVerifier = argon2.verify,
		private readonly hashPassword: PasswordHasher = (password) =>
			argon2.hash(password, { type: argon2.argon2id }),
	) {}

	async getProfile(userId: number): Promise<ProfileUser> {
		const user = await this.profileRepository.findById(userId);
		if (!user) throw new ProfileNotFoundError();
		return user;
	}

	async updateProfile(
		userId: number,
		input: UpdateProfileDto,
	): Promise<ProfileUser> {
		const user = await this.getProfile(userId);
		const { currentPassword, ...data } = input;

		if (!(await this.verifyPassword(user.passwordHash, currentPassword))) {
			throw new CurrentPasswordError("Your current password is incorrect");
		}

		return this.profileRepository.update(userId, data);
	}

	async changePassword(
		userId: number,
		input: ChangePasswordDto,
	): Promise<void> {
		const user = await this.getProfile(userId);
		// Anyone holding a leaked seed password could change it, so only an
		// operator can lift the first-login restriction (see activateAdmin).
		if (user.mustChangePassword) throw new AdminActivationRequiredError();
		if (
			!(await this.verifyPassword(user.passwordHash, input.currentPassword))
		) {
			throw new CurrentPasswordError("Your current password is incorrect");
		}
		const passwordHash = await this.hashPassword(input.newPassword);
		await this.profileRepository.updatePassword(userId, passwordHash);
	}
}
