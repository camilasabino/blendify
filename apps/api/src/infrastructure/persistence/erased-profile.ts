import type { Prisma, PrismaClient } from '@prisma/client';

// Releases without the nameless profile refuse a blank display name, so an erased
// one is stored as this placeholder and a rollback can still read the account.
export const ERASED_DISPLAY_NAME = '\u2014';

export const ERASED_PROFILE = {
  displayName: ERASED_DISPLAY_NAME,
  imageUrl: null,
} as const;

const REJECTED_WITH_PROFILE = {
  credentialsRejectedAt: { not: null },
  refreshToken: null,
  OR: [
    { displayName: { not: ERASED_DISPLAY_NAME } },
    { imageUrl: { not: null } },
  ],
} satisfies Prisma.UserWhereInput;

export function countRejectedProfiles(prisma: PrismaClient): Promise<number> {
  return prisma.user.count({ where: REJECTED_WITH_PROFILE });
}

export async function eraseRejectedProfiles(
  prisma: PrismaClient,
): Promise<number> {
  const { count } = await prisma.user.updateMany({
    where: REJECTED_WITH_PROFILE,
    data: ERASED_PROFILE,
  });
  return count;
}
