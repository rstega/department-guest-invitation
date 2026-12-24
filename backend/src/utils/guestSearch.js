const GuestMember = require('../models/GuestMember');
const Invitation = require('../models/Invitation');

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Multi-field guest & invitation matcher across Stay ID (PASS-...),
 * phone number (matches local 09... or international +2519... via last 9 digits),
 * ID/FIN/Passport number, and full name.
 */
async function findBestMatchingGuest({
  passToken = '',
  phoneNumber = '',
  idNumber = '',
  fullName = '',
  query = '',
} = {}) {
  const orFilters = [];

  const cleanToken = String(passToken || '').trim().toUpperCase();
  if (cleanToken) {
    orFilters.push({ passToken: cleanToken });
  }

  const addPhoneFilter = (rawPhone) => {
    const clean = String(rawPhone || '').trim();
    const digits = clean.replace(/\D/g, '');
    if (clean) orFilters.push({ phoneNumber: clean });
    if (digits.length >= 7) {
      const tail = digits.slice(-9);
      orFilters.push({ phoneNumber: new RegExp(`${escapeRegex(tail)}$`) });
    }
  };

  if (phoneNumber) addPhoneFilter(phoneNumber);

  const cleanId = String(idNumber || '').trim();
  if (cleanId) {
    orFilters.push({ idNumber: new RegExp(`^${escapeRegex(cleanId)}$`, 'i') });
  }

  const cleanName = String(fullName || '').trim();
  if (cleanName.length >= 3) {
    orFilters.push({ fullName: new RegExp(escapeRegex(cleanName), 'i') });
  }

  const cleanQuery = String(query || '').trim();
  if (cleanQuery) {
    if (/^PASS-[A-Z0-9]+$/i.test(cleanQuery)) {
      orFilters.push({ passToken: cleanQuery.toUpperCase() });
    } else {
      const digits = cleanQuery.replace(/\D/g, '');
      if (digits.length >= 7) {
        addPhoneFilter(cleanQuery);
      }
      if (cleanQuery.length >= 3) {
        orFilters.push({ idNumber: new RegExp(`^${escapeRegex(cleanQuery)}$`, 'i') });
        orFilters.push({ fullName: new RegExp(escapeRegex(cleanQuery), 'i') });
      }
    }
  }

  if (orFilters.length === 0) {
    return { guest: null, invitation: null };
  }

  const candidates = await GuestMember.find({ $or: orFilters }).sort({ createdAt: -1 }).limit(15).lean();
  if (candidates.length === 0) {
    return { guest: null, invitation: null };
  }

  const invIds = candidates.map((c) => c.invitation);
  const invs = await Invitation.find({ _id: { $in: invIds } })
    .populate('departmentId', 'name code building floor botChatId')
    .lean();
  const invMap = new Map(invs.map((inv) => [String(inv._id), inv]));

  const now = Date.now();
  const score = (c) => {
    const inv = invMap.get(String(c.invitation));
    if (!inv) return 0;
    const valid = !inv.validUntil || new Date(inv.validUntil).getTime() > now;
    if (inv.status === 'approved' && valid && !c.checkedIn) return 5;
    if (inv.status === 'approved' && valid) return 4;
    if (inv.status === 'pending' || inv.status === 'sent_back') return 3;
    if (inv.status === 'approved') return 2; // expired
    return 1;
  };

  let bestGuest = candidates[0];
  let bestScore = score(bestGuest);
  for (const c of candidates.slice(1)) {
    const s = score(c);
    if (s > bestScore) {
      bestScore = s;
      bestGuest = c;
    }
  }

  return {
    guest: bestGuest,
    invitation: invMap.get(String(bestGuest.invitation)) || null,
  };
}

module.exports = { findBestMatchingGuest, escapeRegex };
