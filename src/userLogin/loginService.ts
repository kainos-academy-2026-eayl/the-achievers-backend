import { randomUUID } from "node:crypto";
import * as argon2 from "argon2";
import { SignJWT } from "jose";
import { writeAuditLog } from "../auditLog";
import type { SessionRepository } from "../auth/sessionRepository";
import { TOKEN_AUDIENCE, TOKEN_ISSUER } from "../auth/verifySessionToken";
import { InvalidCredentialsError } from "../errors/invalidCredentialsError";
import { toUserResponseDto } from "../mappers/userMapper";
import type { LoginUserDto } from "../model/loginUserDto";
import type { LoginRepository } from "./loginRepository";

// Verify a hash even for unknown users, avoiding a fast email-existence check.
const dummyPasswordHash =
	"$argon2id$v=19$m=65536,p=4,t=3$xTJIwg8zM0cHTnXLjwMCtg$pXX27zLaX9/sfr3WD+319Fy5BMFHbiujW/UxcuY0BLo";
const tokenLifetimeSeconds = 3600;

export class LoginService {
	private readonly signingKey: Uint8Array;

	constructor(
		private readonly loginRepository: LoginRepository,
		jwtSecret: string,
		private readonly sessions: Pick<SessionRepository, "create">,
	) {
		this.signingKey = new TextEncoder().encode(jwtSecret);
		if (this.signingKey.byteLength < 32) {
			throw new Error("JWT_SECRET must contain at least 32 bytes");
		}
	}

	async login(input: LoginUserDto, ip: string) {
		const user = await this.loginRepository.findByEmail(input.email);
		const passwordMatches = await argon2.verify(
			user?.passwordHash ?? dummyPasswordHash,
			input.password,
		);
		if (!user || !passwordMatches) {
			writeAuditLog({
				userId: user ? String(user.id) : null,
				action: "login.failure",
				target: "login",
				ip,
			});
			throw new InvalidCredentialsError();
		}
		writeAuditLog({
			userId: String(user.id),
			action: "login.success",
			target: "login",
			ip,
		});

		const isAdmin = Boolean(user.admin);
		const role = isAdmin ? "admin" : "user";

		const sessionId = randomUUID();
		await this.sessions.create(sessionId, user.id);

		const accessToken = await new SignJWT({ role })
			.setProtectedHeader({ alg: "HS256", typ: "JWT" })
			.setSubject(String(user.id))
			.setJti(sessionId)
			.setIssuer(TOKEN_ISSUER)
			.setAudience(TOKEN_AUDIENCE)
			.setIssuedAt()
			.setExpirationTime(`${tokenLifetimeSeconds}s`)
			.sign(this.signingKey);

		return {
			accessToken,
			tokenType: "Bearer",
			expiresIn: tokenLifetimeSeconds,
			mustChangePassword: user.mustChangePassword,
			user: toUserResponseDto(user),
		};
	}
}
