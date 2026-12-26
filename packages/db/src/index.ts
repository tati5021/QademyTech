import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

export * from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  // Connections each process may open (DATABASE_POOL_SIZE, 10 unless set): all the processes together must stay under the
  // database's max_connections (NFR-009).
  const max = Number(process.env.DATABASE_POOL_SIZE);
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL, ...(Number.isInteger(max) && max > 0 ? { max } : {}) });
  return new PrismaClient({ adapter });
}

/** Single Prisma client per process (avoids exhausting connections during hot reload). */
export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
export * from './password-hash';
export * from './course-package';
export * from './course-sync';
export * from './study-aids';
