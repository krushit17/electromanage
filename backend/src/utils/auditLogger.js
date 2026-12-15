import { AuditLog } from '../models/AuditLog.js';

export async function recordAuditLog(
  { actor = null, action, entityType, entityId = null, summary, metadata = null, ipAddress = '' },
  session = null
) {
  await AuditLog.create(
    [
      {
        actor,
        action,
        entityType,
        entityId,
        summary,
        metadata,
        ipAddress,
      },
    ],
    { session }
  );
}
