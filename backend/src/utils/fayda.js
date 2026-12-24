/**
 * Fayda QR parsing — Ethiopian Fayda credential QR.
 * Format: <photo-base64url>:DLT:<full name>:V:<v>:G:<sex>:A:<FIN>:D:<YYYY/MM/DD>:SIGN:<jwt>
 * Pure string work; no I/O. Never generates badges/name tags.
 */

function base64UrlToBase64(s) {
  let out = s.replace(/-/g, '+').replace(/_/g, '/');
  while (out.length % 4 !== 0) out += '=';
  return out;
}

function normalizeSex(c) {
  const v = String(c || '').trim().toUpperCase();
  return v === 'M' || v === 'F' || v === 'X' ? v : '';
}

function normalizeDob(s) {
  const v = String(s || '').trim();
  const m = v.match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : v;
}

function valueAfterTag(parts, tag) {
  const i = parts.indexOf(tag);
  return i >= 0 && i + 1 < parts.length ? parts[i + 1] : undefined;
}

function parseFaydaQr(text) {
  if (!text || typeof text !== 'string') return null;
  const parts = text.split(':');
  if (parts.length < 5) return null;

  const photoRaw = (parts[0] || '').trim();
  // Ensure base64url chars only before constructing data URL
  const isCleanBase64Url = /^[A-Za-z0-9_-]+$/.test(photoRaw);
  const photoDataUrl =
    photoRaw.length > 32 && isCleanBase64Url
      ? `data:image/webp;base64,${base64UrlToBase64(photoRaw)}`
      : null;

  const name = (valueAfterTag(parts, 'DLT') || parts[2] || '').trim();
  const fin = (valueAfterTag(parts, 'A') || '').trim();

  if (!name && !photoDataUrl && !fin) return null;

  return {
    name,
    dateOfBirth: normalizeDob(valueAfterTag(parts, 'D')),
    sex: normalizeSex(valueAfterTag(parts, 'G')),
    fin,
    photoDataUrl,
    raw: text,
  };
}

module.exports = { parseFaydaQr };
