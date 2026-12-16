import adminSeed from "./admin.seed.json" with { type: "json" };
import { activateAdmin } from "../src/adminActivation";
import { createPrismaClient } from "../src/prismaClient";

const prisma = createPrismaClient();

try {
    await activateAdmin(prisma, adminSeed.email, process.env.NEW_ADMIN_PASSWORD);
    console.log(`Activated admin ${adminSeed.email}`);
} finally {
    await prisma.$disconnect();
}
