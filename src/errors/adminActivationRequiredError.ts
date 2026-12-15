export class AdminActivationRequiredError extends Error {
	constructor() {
		super("Admin account must be activated by an operator");
		this.name = "AdminActivationRequiredError";
	}
}
