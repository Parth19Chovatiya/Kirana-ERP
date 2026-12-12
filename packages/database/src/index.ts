import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  process?: { env?: Record<string, string | undefined> };
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log:
      globalForPrisma.process?.env?.NODE_ENV === 'development'
        ? ['error', 'warn']
        : ['error'],
  });

if (globalForPrisma.process?.env?.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export * from '@prisma/client';
