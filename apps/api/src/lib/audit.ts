import type { Prisma } from '@prisma/client';

export async function recordAuditLog(
  tx: Prisma.TransactionClient,
  input: {
    shopId?: string | null;
    actorUserId: string;
    actorRole: string;
    action: string;
    targetType: string;
    targetId?: string | null;
    metadata?: Record<string, unknown>;
    ipAddress?: string;
  },
): Promise<void> {
  await tx.auditLog.create({
    data: {
      shopId: input.shopId ?? null,
      actorUserId: input.actorUserId,
      actorRole: input.actorRole,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      metadataJson: input.metadata ? (input.metadata as Prisma.InputJsonValue) : undefined,
      ipAddress: input.ipAddress ?? null,
    },
  });
}
