// Creates the first Super Admin, or recovers any existing account (new password, 2FA off):
//   ACCOUNT_PHONE=01XXXXXXXXX ACCOUNT_PASSWORD=... [ACCOUNT_NAME=...] npm run account:set
import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/lib/auth";
import { isValidBdPhone, normalizeBdPhone } from "../src/lib/phone";

async function main() {
  const phone = normalizeBdPhone(process.env.ACCOUNT_PHONE || "");
  const password = process.env.ACCOUNT_PASSWORD || "";
  if (!isValidBdPhone(phone) || password.length < 12) {
    throw new Error("Set ACCOUNT_PHONE (BD mobile) and ACCOUNT_PASSWORD (12 or more characters).");
  }
  const passwordHash = await hashPassword(password);
  const user = await prisma.user.upsert({
    where: { phone },
    update: {
      passwordHash,
      twoFactorEnabled: false,
      twoFactorSecret: null,
      twoFactorLastStep: null,
      isActive: true,
      sessionVersion: { increment: 1 },
    },
    create: { phone, passwordHash, role: "SUPER_ADMIN", name: process.env.ACCOUNT_NAME || "Super Admin" },
  });
  console.log(`Ready: ${user.name} (${user.role}, ${user.phone})`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
