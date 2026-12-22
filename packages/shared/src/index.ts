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

/**
 * Auth schemas.
 */
export const RegisterSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  fullName: z.string().trim().min(1).max(120),
  locale: LocaleSchema.optional().default('en'),
});

export const LoginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(1).max(128),
  client: z.enum(['mobile', 'dashboard']).default('mobile'),
  shopSlug: z.string().trim().min(1).max(100).optional(),
});

export const RefreshSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});

export const VerifyEmailSchema = z.object({
  token: z.string().min(1),
});

export const ForgotPasswordSchema = z.object({
  email: z.string().email().max(255),
});

export const ResetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

/**
 * Shop & platform admin schemas.
 */
export const CreateShopSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only'),
  name: z.string().trim().min(2).max(120),
  primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  secondaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  ownerEmail: z.string().email().max(255),
});

export const UpdateShopAdminSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  status: ShopStatusSchema.optional(),
  primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  secondaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  logoUrl: z.string().url().nullable().optional(),
});

/**
 * Staff schemas.
 */
export const InviteStaffSchema = z.object({
  email: z.string().email().max(255),
  role: StaffRoleSchema,
});

export const AcceptInviteSchema = z.object({
  token: z.string().min(1),
  fullName: z.string().trim().min(1).max(120).optional(),
  password: z.string().min(8).max(128).optional(),
});

export const UpdateStaffRoleSchema = z.object({
  role: StaffRoleSchema,
});

/**
 * Member schemas.
 */
export const JoinShopSchema = z.object({
  shopSlug: z.string().trim().min(1).max(100),
});

/**
 * Loyalty, QR & Rewards schemas.
 */
export const GenerateEarnQrSchema = z.object({
  shopSlug: z.string().trim().min(1).max(100),
});

export const GenerateRedeemQrSchema = z.object({
  shopSlug: z.string().trim().min(1).max(100),
  rewardId: z.string().uuid(),
});

export const ScanEarnSchema = z.object({
  qrToken: z.string().min(1),
  idempotencyKey: z.string().trim().min(8).max(128),
  purchaseAmount: z.number().positive().optional(),
});

export const ScanRedeemSchema = z.object({
  qrToken: z.string().min(1),
  idempotencyKey: z.string().trim().min(8).max(128),
});

export const ManualAdjustSchema = z.object({
  delta: z.number().int().refine((v) => v !== 0, 'delta must be non-zero'),
  reason: z.string().trim().min(3).max(255),
  idempotencyKey: z.string().trim().min(8).max(128),
});

export const CreateRewardSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional(),
  pointsCost: z.number().int().positive(),
  imageUrl: z.string().url().optional(),
  isActive: z.boolean().optional().default(true),
  stock: z.number().int().nonnegative().nullable().optional(),
});

export const UpdateRewardSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  pointsCost: z.number().int().positive().optional(),
  imageUrl: z.string().url().nullable().optional(),
  isActive: z.boolean().optional(),
  stock: z.number().int().nonnegative().nullable().optional(),
});

export const UpdateShopSettingsSchema = z.object({
  pointsRuleJson: PointsRuleSchema.optional(),
  tierThresholdsJson: TierThresholdsSchema.optional(),
  primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  secondaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  logoUrl: z.string().url().nullable().optional(),
});
