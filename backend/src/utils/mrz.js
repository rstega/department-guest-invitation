/**
 * Machine-Readable-Zone (MRZ) parsing — ICAO 9303 (TD3 Passport 2x44 & TD1 ID 3x30).
 */

const WEIGHTS = [7, 3, 1];

function charValue(c) {
  if (c >= '0' && c <= '9') return c.charCodeAt(0) - 48;
  if (c >= 'A' && c <= 'Z') return c.charCodeAt(0) - 55;
  return 0;
}

function checkDigit(field) {
  let sum = 0;
  for (let i = 0; i < field.length; i++) {
    sum += charValue(field[i]) * WEIGHTS[i % 3];
  }
  return sum % 10;
}

function matches(field, expected) {
  if (expected === '<' || expected === '') return true;
  return String(checkDigit(field)) === expected;
}

function parseNameField(field) {
  const [rawSurname = '', rawGiven = ''] = field.split('<<');
  const clean = (s) => s.replace(/</g, ' ').replace(/\s+/g, ' ').trim();
  return { surname: clean(rawSurname), givenNames: clean(rawGiven) };
}

function expandDate(yymmdd, kind) {
  if (!/^\d{6}$/.test(yymmdd)) return yymmdd;
  const yy = Number(yymmdd.slice(0, 2));
  const mm = yymmdd.slice(2, 4);
  const dd = yymmdd.slice(4, 6);
  const nowYY = new Date().getFullYear() % 100;
  const century = kind === 'birth' && yy > nowYY ? 1900 : 2000;
  return `${century + yy}-${mm}-${dd}`;
}

function normalizeSex(c) {
  if (c === 'M' || c === 'F' || c === 'X') return c;
  return '';
}

function sanitizeLine(line) {
  return line.toUpperCase().replace(/[^A-Z0-9<]/g, '');
}

function td3CheckScore(line2) {
  let score = 0;
  if (matches(line2.slice(0, 9), line2[9] || '')) score++;
  if (matches(line2.slice(13, 19), line2[19] || '')) score++;
  if (matches(line2.slice(21, 27), line2[27] || '')) score++;
  return score;
}

function tryAlignTd3Line2(candidate) {
  const m = candidate.match(
    /^([A-Z0-9<]{9})([0-9<])([A-Z0O<]{3,5})(\d{6})([0-9<])([MFX<])(\d{6})([0-9<])(.*)$/
  );
  if (!m) return null;
  const [, doc9 = '', docCheck = '<', natRaw = '', dob = '', dobCheck = '<', sex = '<', exp = '', expCheck = '<', rest = ''] = m;
  const natClean = natRaw.replace(/0/g, 'O').replace(/[^A-Z]/g, '').padEnd(3, '<').slice(0, 3);
  return `${doc9}${docCheck}${natClean}${dob}${dobCheck}${sex}${exp}${expCheck}${rest}`
    .padEnd(44, '<')
    .slice(0, 44);
}

function normalizeTd3Line2(raw) {
  const padded = raw.padEnd(44, '<').slice(0, 44);
  let best = padded;
  let bestScore = td3CheckScore(padded);

  for (const offset of [0, 1]) {
    const aligned = tryAlignTd3Line2(raw.slice(offset));
    if (!aligned) continue;
    const score = td3CheckScore(aligned);
    if (score > bestScore || (offset === 0 && score === bestScore)) {
      best = aligned;
      bestScore = score;
    }
  }
  return best;
}

function parseTd3(line1, line2) {
  if (line1[0] !== 'P') return null;

  const l1 = line1.padEnd(44, '<').slice(0, 44);
  const l2 = line2.padEnd(44, '<').slice(0, 44);

  const issuingState = l1.slice(2, 5).replace(/</g, '');
  const { surname, givenNames } = parseNameField(l1.slice(5, 44));

  const documentNumber = l2.slice(0, 9).replace(/</g, '');
  const docCheck = l2[9];
  const nationality = l2.slice(10, 13).replace(/</g, '');
  const dob = l2.slice(13, 19);
  const dobCheck = l2[19];
  const sex = normalizeSex(l2[20]);
  const expiry = l2.slice(21, 27);
  const expiryCheck = l2[27];

  const valid =
    matches(l2.slice(0, 9), docCheck) && matches(dob, dobCheck) && matches(expiry, expiryCheck);

  return {
    documentType: 'passport',
    format: 'TD3',
    documentNumber,
    surname,
    givenNames,
    fullName: [givenNames, surname].filter(Boolean).join(' ').trim(),
    nationality,
    issuingState,
    dateOfBirth: expandDate(dob, 'birth'),
    expiryDate: expandDate(expiry, 'expiry'),
    sex,
    valid,
  };
}

function parseTd1(line1, line2, line3) {
  if (line1[0] !== 'I' && line1[0] !== 'A' && line1[0] !== 'C') return null;

  const l1 = line1.padEnd(30, '<').slice(0, 30);
  const l2 = line2.padEnd(30, '<').slice(0, 30);
  const l3 = line3.padEnd(30, '<').slice(0, 30);

  const issuingState = l1.slice(2, 5).replace(/</g, '');
  const documentNumber = l1.slice(5, 14).replace(/</g, '');
  const docCheck = l1[14];

  const dob = l2.slice(0, 6);
  const dobCheck = l2[6];
  const sex = normalizeSex(l2[7]);
  const expiry = l2.slice(8, 14);
  const expiryCheck = l2[14];
  const nationality = l2.slice(15, 18).replace(/</g, '');
  const compositeCheck = l2[29] || '<';
  const compositeData = l1.slice(5, 30) + l2.slice(0, 7) + l2.slice(8, 15) + l2.slice(18, 29);

  const { surname, givenNames } = parseNameField(l3.slice(0, 30));

  const valid =
    matches(l1.slice(5, 14), docCheck) &&
    matches(dob, dobCheck) &&
    matches(expiry, expiryCheck) &&
    matches(compositeData, compositeCheck);

  return {
    documentType: 'id',
    format: 'TD1',
    documentNumber,
    surname,
    givenNames,
    fullName: [givenNames, surname].filter(Boolean).join(' ').trim(),
    nationality,
    issuingState,
    dateOfBirth: expandDate(dob, 'birth'),
    expiryDate: expandDate(expiry, 'expiry'),
    sex,
    valid,
  };
}

function parseMrz(text) {
  if (!text || typeof text !== 'string') return null;
  const lines = text
    .split(/\r?\n/)
    .map(sanitizeLine)
    .filter(
      (l) =>
        l.length >= 25 &&
        (/</.test(l) || /^P[A-Z<][A-Z]{3}/.test(l) || /^[A-Z0-9<]{9}\d[A-Z0O<]{3,5}\d{6}/.test(l))
    );

  let bestTd3 = null;
  for (let i = 0; i < lines.length; i++) {
    const rawL1 = lines[i];
    if (rawL1.length < 34 || rawL1.length > 56 || rawL1[0] !== 'P') continue;

    for (const offset of [1, 2]) {
      const rawL2 = lines[i + offset];
      if (!rawL2 || rawL2.length < 32 || rawL2.length > 56) continue;
      const digitCount = (rawL2.match(/\d/g) || []).length;
      if (digitCount < 8) continue;

      const l1 = rawL1.padEnd(44, '<').slice(0, 44);
      const l2 = normalizeTd3Line2(rawL2);
      const result = parseTd3(l1, l2);
      if (!result || (!result.fullName && !result.documentNumber)) continue;

      const score = (result.valid ? 10 : 0) + td3CheckScore(l2) + (offset === 1 ? 1 : 0);
      if (!bestTd3 || score > bestTd3.score) {
        bestTd3 = { result, score };
      }
    }
  }
  if (bestTd3) return bestTd3.result;

  const td1 = lines
    .filter((l) => l.length >= 27 && l.length <= 34)
    .map((l) => l.padEnd(30, '<').slice(0, 30));
  if (td1.length >= 3) {
    for (let i = td1.length - 3; i >= 0; i--) {
      const result = parseTd1(td1[i], td1[i + 1], td1[i + 2]);
      if (result) return result;
    }
  }

  return null;
}

module.exports = { checkDigit, parseMrz, parseTd3, parseTd1 };
