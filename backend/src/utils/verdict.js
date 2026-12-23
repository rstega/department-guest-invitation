function computeDefaultValidUntil(scheduledDate, stayHours) {
  const base = Math.max(Date.now(), scheduledDate ? new Date(scheduledDate).getTime() : Date.now());
  const hours = stayHours || 12;
  return new Date(base + hours * 3600 * 1000);
}

function computeClearanceVerdict(guest, invitation) {
  if (!guest || !invitation) {
    return {
      clearance: 'NOT_FOUND',
      trafficColor: 'red',
      stayStatus: 'NOT_FOUND',
      welcome: false,
      headline: 'NO ACTIVE INVITATION FOUND',
      detail: 'Visitor is not on an approved list. You may submit a Door Entry Request to their destination department.',
    };
  }
  if (invitation.status === 'rejected') {
    return {
      clearance: 'DENIED',
      trafficColor: 'red',
      stayStatus: 'DENIED',
      welcome: false,
      headline: 'NOT WELCOME — ENTRY DENIED',
      detail: invitation.gatekeeperFeedback || 'This request was rejected. Do not admit to the premise.',
    };
  }
  if (invitation.status === 'sent_back') {
    return {
      clearance: 'SENT_BACK',
      trafficColor: 'yellow',
      stayStatus: 'SENT_BACK',
      welcome: false,
      headline: 'NOT CLEARED — SENT BACK TO DEPARTMENT',
      detail: invitation.gatekeeperFeedback || 'Waiting on the inviting department to revise and resubmit.',
    };
  }
  if (invitation.status === 'pending') {
    return {
      clearance: 'PENDING',
      trafficColor: 'yellow',
      stayStatus: 'PENDING',
      welcome: false,
      headline: 'PENDING APPROVAL — HOLD AT GATE',
      detail: 'Invitation or door request is still awaiting approval before premise entry.',
    };
  }

  const now = Date.now();
  const validUntilMs = invitation.validUntil ? new Date(invitation.validUntil).getTime() : null;
  if (validUntilMs && now > validUntilMs) {
    return {
      clearance: 'EXPIRED',
      trafficColor: 'red',
      stayStatus: 'EXPIRED',
      welcome: false,
      headline: 'STAY EXPIRED — NOT VALID',
      detail: `Stay validity ended on ${new Date(validUntilMs).toLocaleString()}.`,
    };
  }

  const expiringSoon = Boolean(validUntilMs && validUntilMs - now <= 30 * 60 * 1000);
  if (guest.checkedIn) {
    return {
      clearance: 'ALREADY_CHECKED_IN',
      trafficColor: expiringSoon ? 'yellow' : 'green',
      stayStatus: expiringSoon ? 'EXPIRING_SOON' : 'VALID',
      welcome: false,
      headline: expiringSoon ? 'VALID STAY — EXPIRING SOON' : 'VALID STAY — CHECKED IN ON PREMISE',
      detail: `Checked in at ${guest.checkedInAt ? new Date(guest.checkedInAt).toLocaleTimeString() : 'gate'}.`,
    };
  }

  return {
    clearance: 'WELCOME',
    trafficColor: expiringSoon ? 'yellow' : 'green',
    stayStatus: expiringSoon ? 'EXPIRING_SOON' : 'VALID',
    welcome: true,
    headline: 'WELCOME TO PREMISE — CLEARED FOR ENTRY',
    detail: `Authorized to proceed to ${invitation.departmentId?.name || 'assigned department'}.`,
  };
}

module.exports = { computeDefaultValidUntil, computeClearanceVerdict };
