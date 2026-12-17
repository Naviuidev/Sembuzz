import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const LOGIN_ID = 'Sembuzz@data';
const PASSWORD = 'Sembuzzdata@1998';
const NAME = 'Data Fetch Admin';
const EMAIL = 'sembuzz@data';

const prisma = new PrismaClient({} as any);

async function main() {
  const existing = await prisma.dataFetchAdmin.findUnique({ where: { loginId: LOGIN_ID } });
  if (existing) {
    console.log(`Data Fetch Admin already exists (${LOGIN_ID}).`);
    return;
  }

  const hashedPassword = await bcrypt.hash(PASSWORD, 10);
  const platformUser =
    (await prisma.platformUser.findUnique({ where: { email: EMAIL } })) ??
    (await prisma.platformUser.create({ data: { email: EMAIL } }));

  const admin = await prisma.dataFetchAdmin.create({
    data: {
      platformUserId: platformUser.id,
      loginId: LOGIN_ID,
      name: NAME,
      email: EMAIL,
      password: hashedPassword,
      isActive: true,
      isFirstLogin: false,
    },
  });

  console.log('Data Fetch Admin created.');
  console.log(`  Login ID: ${admin.loginId}`);
  console.log(`  Portal:   /data-fetch-admin/login`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
