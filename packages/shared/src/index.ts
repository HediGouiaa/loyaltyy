import { z } from 'zod';

/**
 * Standard API response envelope schemas and types.
 */
export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiError {
  success: false;
  error: ApiErrorDetail;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

/**
 * Supported user locales (English, French, Arabic with RTL).
 */
export const LocaleSchema = z.enum(['en', 'fr', 'ar']);
export type Locale = z.infer<typeof LocaleSchema>;

/**
 * Shop-scoped staff roles.
 */
export const StaffRoleSchema = z.enum(['owner', 'manager', 'cashier']);
export type StaffRole = z.infer<typeof StaffRoleSchema>;

/**
 * Platform-level roles.
 */
export const PlatformRoleSchema = z.enum(['platform_admin']);
export type PlatformRole = z.infer<typeof PlatformRoleSchema>;

/**
 * All possible actor roles in the system.
 */
export const ActorRoleSchema = z.enum([
  'platform_admin',
  'owner',
  'manager',
  'cashier',
  'customer',
]);
export type ActorRole = z.infer<typeof ActorRoleSchema>;

/**
 * Shop status.
 */
export const ShopStatusSchema = z.enum(['active', 'suspended']);
export type ShopStatus = z.infer<typeof ShopStatusSchema>;

/**
 * Loyalty ledger entry types.
 */
export const LedgerEntryTypeSchema = z.enum(['earn', 'redeem', 'manual_adjust']);
export type LedgerEntryType = z.infer<typeof LedgerEntryTypeSchema>;

/**
 * Shop points earning configuration.
 */
export const PointsRuleSchema = z.object({
  mode: z.enum(['fixed_per_visit', 'per_amount']).default('fixed_per_visit'),
  pointsPerVisit: z.number().int().positive().default(10),
  pointsPerCurrencyUnit: z.number().nonnegative().default(1),
});
export type PointsRule = z.infer<typeof PointsRuleSchema>;

/**
 * Shop tier thresholds (lifetime points required).
 */
export const TierThresholdsSchema = z.object({
  bronze: z.number().int().nonnegative().default(0),
  silver: z.number().int().positive().default(100),
  gold: z.number().int().positive().default(500),
});
export type TierThresholds = z.infer<typeof TierThresholdsSchema>;

export const MembershipTierSchema = z.enum(['bronze', 'silver', 'gold']);
export type MembershipTier = z.infer<typeof MembershipTierSchema>;
