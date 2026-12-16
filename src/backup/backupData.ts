import type {
	Admin,
	Cart,
	CartItem,
	Order,
	OrderItem,
	Product,
	Review,
	StripePayment,
	StripePaymentItem,
	User,
	UserAddresses,
} from "../generated/prisma/client";

export interface BackupData {
	users: User[];
	admins: Admin[];
	userAddresses: UserAddresses[];
	products: Product[];
	carts: Cart[];
	cartItems: CartItem[];
	orders: Order[];
	orderItems: OrderItem[];
	reviews: Review[];
	stripePayments: StripePayment[];
	stripePaymentItems: StripePaymentItem[];
}

type FieldType =
	| "int"
	| "int?"
	| "number?"
	| "string"
	| "string?"
	| "boolean"
	| "date";

// `satisfies` makes a schema change fail to compile until the backup format
// is updated, so new columns cannot be silently left out of backups.
const tableFields = {
	users: {
		id: "int",
		email: "string",
		name: "string",
		passwordHash: "string",
		phone: "string?",
		safeWordHint: "string?",
		safeWordHash: "string?",
		creditBalancePence: "int",
		mustChangePassword: "boolean",
		createdAt: "date",
	},
	admins: { id: "int", userId: "int", createdAt: "date" },
	userAddresses: {
		addressId: "int",
		userId: "int",
		addressType: "string",
		label: "string?",
		addressLine1: "string?",
		addressLine2: "string?",
		city: "string?",
		postcode: "string?",
	},
	products: {
		id: "string",
		name: "string",
		description: "string?",
		category: "string",
		pricePence: "int?",
		rating: "number?",
		reviewCount: "int",
		stock: "int",
	},
	carts: { id: "string" },
	cartItems: { cartId: "string", productId: "string", quantity: "int" },
	orders: {
		id: "string",
		reference: "string",
		userId: "int",
		status: "string",
		paymentMethod: "string",
		subtotalPence: "int",
		shippingPence: "int",
		totalPence: "int",
		addressLine1: "string",
		addressLine2: "string?",
		city: "string",
		postcode: "string",
		createdAt: "date",
	},
	orderItems: {
		id: "int",
		orderId: "string",
		productId: "string?",
		productName: "string",
		unitPricePence: "int",
		quantity: "int",
	},
	reviews: {
		id: "int",
		userId: "int",
		productId: "string",
		orderId: "string",
		rating: "int",
		comment: "string?",
		createdAt: "date",
		updatedAt: "date",
	},
	stripePayments: {
		id: "string",
		userId: "int",
		cartId: "string",
		sessionId: "string?",
		status: "string",
		expiresAt: "date",
		subtotalPence: "int",
		shippingPence: "int",
		totalPence: "int",
		addressLine1: "string",
		addressLine2: "string?",
		city: "string",
		postcode: "string",
	},
	stripePaymentItems: {
		id: "int",
		paymentId: "string",
		productId: "string?",
		productName: "string",
		unitPricePence: "int",
		quantity: "int",
	},
} as const satisfies {
	[Table in keyof BackupData]: Record<
		keyof BackupData[Table][number],
		FieldType
	>;
};

const INT_MIN = -2_147_483_648;
const INT_MAX = 2_147_483_647;

function parseField(value: unknown, type: FieldType): unknown {
	if (type.endsWith("?") && value === null) return null;
	switch (type) {
		case "int":
		case "int?":
			return Number.isInteger(value) &&
				(value as number) >= INT_MIN &&
				(value as number) <= INT_MAX
				? value
				: undefined;
		case "number?":
			return Number.isFinite(value) ? value : undefined;
		case "string":
		case "string?":
			return typeof value === "string" ? value : undefined;
		case "boolean":
			return typeof value === "boolean" ? value : undefined;
		case "date": {
			if (typeof value !== "string") return undefined;
			const date = new Date(value);
			return Number.isNaN(date.getTime()) ? undefined : date;
		}
	}
}

function parseRow(
	value: unknown,
	fields: Record<string, FieldType>,
): Record<string, unknown> | null {
	if (typeof value !== "object" || value === null || Array.isArray(value)) {
		return null;
	}
	const row: Record<string, unknown> = {};
	for (const [field, type] of Object.entries(fields)) {
		const parsed = parseField((value as Record<string, unknown>)[field], type);
		if (parsed === undefined) return null;
		row[field] = parsed;
	}
	return row;
}

// Rebuilds every row from the known columns only, so unexpected properties in
// a backup never reach the database.
export function parseBackupData(value: unknown): BackupData | null {
	if (typeof value !== "object" || value === null) return null;
	const input = value as Record<string, unknown>;
	const newTables = [
		"carts",
		"cartItems",
		"stripePayments",
		"stripePaymentItems",
	];
	const legacy = newTables.every((table) => !(table in input));
	const data: Record<string, unknown[]> = {};
	for (const [table, fields] of Object.entries(tableFields)) {
		const rows = legacy && newTables.includes(table) ? [] : input[table];
		if (!Array.isArray(rows)) return null;
		const parsedRows = [];
		for (const row of rows) {
			const parsed = parseRow(
				legacy && table === "orders" && typeof row === "object" && row !== null
					? { paymentMethod: "credit", ...row }
					: row,
				fields,
			);
			if (parsed === null) return null;
			parsedRows.push(parsed);
		}
		data[table] = parsedRows;
	}
	return data as unknown as BackupData;
}
