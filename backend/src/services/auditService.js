const AuditLog = require('../models/AuditLog');

async function recordAudit({ invitationId = null, user = null, action, details = '', metadata = null }) {
  try {
    await AuditLog.create({
      invitation: invitationId || null,
      performedById: user?.id || (user?._id ? String(user._id) : null),
      performedByName: user?.name || user?.fullName || 'System',
      performedByRole: user?.role || '',
      action,
      details,
      metadata,
    });
  } catch (err) {
    console.error('[AuditLog] Failed to write audit entry:', err.message);
  }
}

module.exports = { recordAudit };
