export const USER_DATA_CACHE = 'USER_DATA_CACHE' as const;

export interface UserDataCachePort {
  purgeOwner(userId: string): Promise<void>;
}
