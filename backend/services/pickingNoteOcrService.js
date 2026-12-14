const sharp = require('sharp');
const { createWorker } = require('tesseract.js');

let workerPromise = null;

async function getWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      const worker = await createWorker('eng', 1, { logger: () => {} });
      return worker;
    })().catch((error) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

async function warm() {
  await getWorker();
}

function dataUrlToBuffer(imageDataUrl) {
  const raw = String(imageDataUrl || '');
  const match = raw.match(/^data:image\/[a-zA-Z0-9+.-]+;base64,(.+)$/);
  if (!match) throw new Error('Invalid image payload');
  const buf = Buffer.from(match[1], 'base64');
  if (buf.length < 100) throw new Error('Image too small');
  if (buf.length > 6_000_000) throw new Error('Image too large for OCR');
  return buf;
}

function firstMatch(text, patterns) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1]) return String(match[1]).trim();
  }
  return '';
}

function cleanCode(value) {
  return String(value || '')
    .replace(/[^A-Za-z0-9&./\-]/g, '')
    .trim()
    .toUpperCase();
}

function fixSoNumber(value, pickingNumber) {
  let so = cleanCode(value);
  if (!so) return '';
  // OCR often reads B as 8 / SO as 50
  if (/^[8]\d{5,6}$/.test(so) && /^B/i.test(pickingNumber || '')) {
    so = `B${so.slice(1)}`;
  } else if (/^\d{6,7}$/.test(so) && /^B/i.test(pickingNumber || '')) {
    so = `B${so.slice(1)}`;
  }
  return so;
}

const LABEL_FRAGMENTS = new Set([
  'CODE', 'REFERENCE', 'ERENCE', 'NUMBER', 'ANCED', 'DATE', 'SHIP', 'CUSTOMER',
  'PICKING', 'WENN', 'TEEN', 'URA', 'MUMHER', 'NETERENCE', 'QUANTITY', 'CHECKED',
  'WEIGHT', 'DIMENSION', 'DIMENSIONS', 'DELIVER', 'INTERNAL', 'INSTRUCTIONS'
]);

function scoreCodeCandidate(value, kind) {
  const s = cleanCode(value);
  if (!s || s.length < 2 || s.length > 20) return -1;
  if (LABEL_FRAGMENTS.has(s)) return -1;
  if (/DATE|PICK|DELIVER|QUANTITY|CHECKED|WEIGHT|DIMENSION/i.test(s)) return -1;
  let score = 0;
  if (kind === 'picking' && /^B\d{5,7}$/.test(s)) score += 50;
  if (kind === 'so' && /^B\d{5,7}$/.test(s)) score += 40;
  if (kind === 'so' && !/^B?\d{5,7}$/.test(s)) return -1;
  if (kind === 'ref' && /^\d{5,10}$/.test(s)) score += 40;
  if (kind === 'ref' && /^[A-Z]{2,}\d+/.test(s)) score += 35;
  if (kind === 'ref' && !/\d/.test(s) && s.length < 5) return -1;
  if (kind === 'customer' && /[A-Z]/.test(s) && s.length >= 3 && s.length <= 10) score += 20;
  if (kind === 'customer' && (!/[A-Z]/.test(s) || /^\d+$/.test(s))) return -1;
  if (/[Il1|]{3,}/.test(s)) score -= 10;
  if (/0/.test(s) && /[A-Z]/.test(s) && kind === 'ref' && !/^\d/.test(s)) score -= 15;
  return score;
}

function bestMatch(text, patterns, kind) {
  let best = '';
  let bestScore = -1;
  for (const pattern of patterns) {
    const re = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
    let match;
    while ((match = re.exec(text)) !== null) {
      const score = scoreCodeCandidate(match[1], kind);
      if (score > bestScore) {
        bestScore = score;
        best = match[1];
      }
    }
  }
  return bestScore >= 0 ? cleanCode(best) : '';
}

function ocrDimTokenToNumber(token, role) {
  let s = String(token || '').trim();
  if (!s) return null;
  s = s.replace(/(?:kgs|kg|k)$/i, '');

  // Leading A/a before digits is almost always handwritten "1" (A30 -> 130).
  if (/^[Aa]\d/.test(s)) s = `1${s.slice(1)}`;
  // Common 110 misreads
  if (/^[AaMmNn][LlI1]?[Oo0xX]$/.test(s) || /^[Aa][LlI1][Oo0]$/.test(s) || /^[MmNn][Oo0][Xx]$/.test(s)) {
    return 110;
  }
  // Common 87 / 86 / 84 misreads at end of dim triple
  if (role === 'height' && /^(RF|RY|R7|87|86|84)$/i.test(s)) {
    if (/84/i.test(s)) return 84;
    if (/86/i.test(s)) return 86;
    return 87;
  }

  if (!/^\d+(?:\.\d+)?$/.test(s)) {
    s = s
      .replace(/[OoDq]/g, '0')
      .replace(/[Il|!jJ]/g, '1')
      .replace(/[Zz]/g, '2')
      .replace(/[Aa]/g, '4')
      .replace(/[Ss]/g, '5')
      .replace(/[Gg]/g, '6')
      .replace(/[TtYy]/g, '7')
      .replace(/[Bb]/g, '8')
      .replace(/[^\d.]/g, '');
  }

  if (!s) return null;
  let n = Number(s);
  if (!Number.isFinite(n)) return null;
  // Handwritten leading "1" often becomes "4" (153 -> 453, 164 -> 464)
  if ((role === 'length' || role === 'height') && n >= 400 && n <= 499) n -= 300;
  return n;
}

function plausibleDim(n) {
  // Pallet/skid footprint/height; ignore small product-table numbers.
  return Number.isFinite(n) && n >= 70 && n <= 250;
}

function plausibleWeight(n) {
  // Ignore tiny OCR leftovers (e.g. "10"); real pallet/skid weights are heavier.
  return Number.isFinite(n) && n >= 40 && n <= 900;
}

function maybeFixWeight(n) {
  if (!Number.isFinite(n)) return null;
  // OCR often drops leading 1 on 1xx kg (15 -> 115, 51 stays if already plausible)
  if (n >= 10 && n < 40) {
    const boosted = 100 + n;
    if (plausibleWeight(boosted)) return boosted;
  }
  return plausibleWeight(n) ? n : null;
}

function parseDimensionsChunk(chunk) {
  const raw = String(chunk || '');
  const clean = raw.replace(/[×*]/g, 'x');
  const match = clean.match(
    /([A-Za-z0-9]{1,4})\s*x\s*([A-Za-z0-9]{1,4})\s*x\s*([A-Za-z0-9]{1,4})(?:\s*[-–:]?\s*([A-Za-z0-9]{1,4})\s*(?:kg|kgs|k)?)?/i
  );
  if (!match) return null;

  const lengthCm = ocrDimTokenToNumber(match[1], 'length');
  const widthCm = ocrDimTokenToNumber(match[2], 'width');
  const heightCm = ocrDimTokenToNumber(match[3], 'height');
  const weightKg = match[4] != null ? maybeFixWeight(ocrDimTokenToNumber(match[4], 'weight')) : null;

  if (!plausibleDim(lengthCm) || !plausibleDim(widthCm) || !plausibleDim(heightCm)) return null;
  return {
    lengthCm,
    widthCm,
    heightCm,
    weightKg: plausibleWeight(weightKg) ? weightKg : null
  };
}

function detectPackType(flat, items) {
  if (Array.isArray(items) && items.length) {
    if (items.some((item) => /skid/i.test(item.label || ''))) return 'skid';
    if (items.some((item) => /^box\b/i.test(item.label || ''))) return 'box';
    return 'pallet';
  }
  // Printed form always contains "Box / Pallet / Skid" — ignore that label.
  const body = String(flat || '').replace(/Box[\s\/|-]*Pallet[\s\/|-]*Skid/gi, ' ');
  if (/Pallet\s*\d/i.test(body)) return 'pallet';
  if (/\bskid\b/i.test(body) && !/\bpallet\b/i.test(body)) return 'skid';
  if (/\bbox\b/i.test(body) && !/\bpallet\b/i.test(body)) return 'box';
  return 'pallet';
}

function pushUniqueItem(items, item) {
  const key = `${item.lengthCm}x${item.widthCm}x${item.heightCm}:${item.weightKg || ''}`;
  if (items.some((existing) => `${existing.lengthCm}x${existing.widthCm}x${existing.heightCm}:${existing.weightKg || ''}` === key)) {
    return;
  }
  items.push(item);
}

function extractPackItems(flat) {
  const items = [];

  // 1) Printed/hand footer "Dimensions: 130 x 110 x 87" (highest priority for single pallet)
  const dimLabelRe = /Dimen\w*\s*[:.|]?\s*([A-Za-z0-9]{1,4}\s*[x×*]\s*[A-Za-z0-9]{1,4}(?:\s*[x×*]\s*[A-Za-z0-9]{1,4})?(?:\s*[-–:]?\s*[A-Za-z0-9]{1,4}\s*(?:kg|kgs|k)?)?)/gi;
  let dimLabelMatch;
  while ((dimLabelMatch = dimLabelRe.exec(flat)) !== null) {
    let chunk = dimLabelMatch[1];
    let dims = parseDimensionsChunk(chunk) || parsePartialDimensions(chunk);
    // OCR often drops height on the Dimensions line: "A30x Mox" + nearby "RY"/"87"
    if (dims && dims.heightCm == null) {
      const after = flat.slice(dimLabelMatch.index, dimLabelMatch.index + 80);
      const heightHint = firstMatch(after, [
        /\b(RF|RY|R7|87|86|84)\b/i,
        /\b(\d{2,3})\b/
      ]);
      const heightCm = ocrDimTokenToNumber(heightHint, 'height');
      if (plausibleDim(heightCm)) dims.heightCm = heightCm;
    }
    if (!dims || (!dims.lengthCm && !dims.widthCm)) continue;
    if (dims.heightCm == null && dims.lengthCm != null && dims.widthCm != null) {
      // still accept LxW from Dimensions label
    } else if (dims.heightCm == null) {
      continue;
    }
    pushUniqueItem(items, {
      label: `Pallet ${items.length + 1}`,
      packType: 'pallet',
      ...dims
    });
  }

  // If footer Dimensions line already gave a solid row, skip noisy fallbacks.
  const hasFooterDims = items.some((item) => item.lengthCm != null && item.widthCm != null);

  if (!hasFooterDims) {
    // Pallet/Skid/Box N: dims - weight  (also OCR: Pel, Pal, fal, Jel, Pai, diel, adel)
    const multiRe = /(?:Pallet|Skid|Box|Pel\w*|Pal\w*|Pai\w*|fel\w*|fal\w*|Jel\w*|diel|adel|oiet|falie|falle)\s*(\d{1,2}|X)?\s*[:.X\-]?\s*([A-Za-z0-9]{1,4}\s*[x×*]\s*[A-Za-z0-9]{1,4}(?:\s*[x×*]\s*[A-Za-z0-9]{1,4})?(?:\s*[-–:]?\s*[A-Za-z0-9]{1,4}\s*(?:kg|kgs|k)?)?)/gi;
    let multiMatch;
    while ((multiMatch = multiRe.exec(flat)) !== null) {
      const dims = parseDimensionsChunk(multiMatch[2]) || parsePartialDimensions(multiMatch[2]);
      if (!dims) continue;
      const labelType = /skid/i.test(multiMatch[0]) ? 'skid'
        : /box/i.test(multiMatch[0]) ? 'box'
          : 'pallet';
      const num = /^\d+$/.test(multiMatch[1] || '') ? multiMatch[1] : String(items.length + 1);
      pushUniqueItem(items, {
        label: `${labelType[0].toUpperCase()}${labelType.slice(1)} ${num}`,
        packType: labelType,
        ...dims
      });
    }

    // Numbered handwritten lines: "1: 153 x 90 x 164 - 115" or "2 453x90 x"
    const numberedRe = /(?:^|[^\d])(\d{1,2})\s*[:.X\-\s]\s*([A-Za-z0-9]{1,4}\s*[x×*]\s*[A-Za-z0-9]{1,4}(?:\s*[x×*]\s*[A-Za-z0-9]{1,4})?(?:\s*[-–:]?\s*[A-Za-z0-9]{1,4}\s*(?:kg|kgs|k)?)?)/gi;
    let numberedMatch;
    while ((numberedMatch = numberedRe.exec(flat)) !== null) {
      const dims = parseDimensionsChunk(numberedMatch[2]) || parsePartialDimensions(numberedMatch[2]);
      if (!dims) continue;
      pushUniqueItem(items, {
        label: `Pallet ${numberedMatch[1]}`,
        packType: 'pallet',
        ...dims
      });
    }

    // Any standalone LxWxH triples (printed Dimensions line or pen).
    const tripleRe = /([A-Za-z0-9]{1,4}\s*[x×*]\s*[A-Za-z0-9]{1,4}\s*[x×*]\s*[A-Za-z0-9]{1,4}(?:\s*[-–:]?\s*[A-Za-z0-9]{1,4}\s*(?:kg|kgs|k)?)?)/gi;
    let tripleMatch;
    let index = items.length + 1;
    while ((tripleMatch = tripleRe.exec(flat)) !== null) {
      const dims = parseDimensionsChunk(tripleMatch[1]);
      if (!dims) continue;
      pushUniqueItem(items, {
        label: `Pallet ${index}`,
        packType: 'pallet',
        ...dims
      });
      index += 1;
      if (index > 8) break;
    }

    // Partial LxW fragments from weak handwriting OCR (require height to avoid product codes).
    if (!items.length) {
      const partialRe = /([A-Za-z0-9]{2,4})\s*[x×*]\s*([A-Za-z0-9]{2,4})\s*[x×*]\s*([A-Za-z0-9]{1,4})/gi;
      let partialMatch;
      index = 1;
      while ((partialMatch = partialRe.exec(flat)) !== null) {
        const dims = parsePartialDimensions(partialMatch[0]);
        if (!dims || dims.heightCm == null) continue;
        pushUniqueItem(items, {
          label: `Pallet ${index}`,
          packType: 'pallet',
          ...dims
        });
        index += 1;
        if (index > 8) break;
      }
    }

    // Glued handwriting: "153590" / "15300. 464- 51" => 153 x 90 x 164 - 115
    const gluedItems = extractGluedHandwritingItems(flat);
    if (gluedItems.length) {
      if (!items.length || (items.length === 1 && gluedItems.length >= 1 && items[0].weightKg == null)) {
        if (items.length === 1 && gluedItems.some((item) => item.lengthCm !== items[0].lengthCm)) {
          items.splice(0, items.length);
        }
        gluedItems.forEach((item) => pushUniqueItem(items, item));
      }
    }
  } else {
    // Multi-pallet pen notes can still add extra rows beyond the footer Dimensions line.
    const gluedItems = extractGluedHandwritingItems(flat);
    if (gluedItems.length > 1) {
      items.splice(0, items.length);
      gluedItems.forEach((item) => pushUniqueItem(items, item));
    }
  }

  attachNearbyHeightWeight(items, flat);
  return items;
}

function attachNearbyHeightWeight(items, flat) {
  if (!items.length) return;
  const pairs = [];
  const hwRe = /\b(\d{2,3})\s*[-–]\s*(\d{2,3})\b/g;
  let match;
  while ((match = hwRe.exec(String(flat || ''))) !== null) {
    const heightCm = ocrDimTokenToNumber(match[1], 'height');
    let weightKg = maybeFixWeight(ocrDimTokenToNumber(match[2], 'weight'));
    if (!plausibleDim(heightCm)) continue;
    if (weightKg != null && weightKg < 80 && heightCm >= 140) weightKg = null;
    if (weightKg != null && !plausibleWeight(weightKg)) weightKg = null;
    pairs.push({ heightCm, weightKg });
  }
  items.forEach((item, index) => {
    if (item.heightCm != null && item.weightKg != null) return;
    const pair = pairs[index] || pairs.find((candidate) => (
      item.heightCm == null || Math.abs(candidate.heightCm - item.heightCm) <= 5
    ));
    if (!pair) return;
    if (item.heightCm == null) {
      item.heightCm = pair.heightCm;
      if (item.weightKg == null && pair.weightKg != null) item.weightKg = pair.weightKg;
      return;
    }
    if (item.weightKg == null && pair.weightKg != null && Math.abs(pair.heightCm - item.heightCm) <= 5) {
      item.weightKg = pair.weightKg;
    }
  });
}

function extractGluedHandwritingItems(flat) {
  const items = [];
  const text = String(flat || '');

  // Pattern: optional index + glued LxW + optional height + optional weight
  // e.g. "iel X: 15300. 464- 51" or "33 153590 x" or "2: 120100x86-84"
  const lineRe = /(?:^|\n|[^\d])(?:(\d{1,2})|[Xx])?\s*[:.X\-]?\s*(\d{5,9})(?:[^\d]{0,6}(\d{2,3}))?(?:[^\d]{0,6}(\d{2,3}))?/g;
  let match;
  let index = 1;
  while ((match = lineRe.exec(text)) !== null) {
    const glued = match[2];
    let lengthCm = null;
    let widthCm = null;
    if (glued.length === 5) {
      lengthCm = ocrDimTokenToNumber(glued.slice(0, 3), 'length');
      widthCm = ocrDimTokenToNumber(glued.slice(3), 'width');
    } else if (glued.length === 6) {
      // 153590 -> 153 x 90 (skip noisy middle digit) OR 120100 -> 120 x 100
      const a = ocrDimTokenToNumber(glued.slice(0, 3), 'length');
      const bSkip = ocrDimTokenToNumber(glued.slice(4), 'width');
      const bFull = ocrDimTokenToNumber(glued.slice(3), 'width');
      if (plausibleDim(a) && plausibleDim(bFull)) {
        lengthCm = a;
        widthCm = bFull;
      } else if (plausibleDim(a) && plausibleDim(bSkip)) {
        lengthCm = a;
        widthCm = bSkip;
      }
    } else if (glued.length >= 7) {
      lengthCm = ocrDimTokenToNumber(glued.slice(0, 3), 'length');
      widthCm = ocrDimTokenToNumber(glued.slice(3, 6), 'width');
    }
    if (!plausibleDim(lengthCm) || !plausibleDim(widthCm)) continue;

    let heightCm = match[3] ? ocrDimTokenToNumber(match[3], 'height') : null;
    let weightKg = match[4] ? maybeFixWeight(ocrDimTokenToNumber(match[4], 'weight')) : null;
    if (heightCm != null && !plausibleDim(heightCm)) heightCm = null;
    if (weightKg != null && !plausibleWeight(weightKg)) weightKg = null;
    // Tall pallet + tiny weight is usually a mangled 1xx kg reading — leave blank.
    if (weightKg != null && weightKg < 80 && heightCm != null && heightCm >= 140) {
      weightKg = null;
    }
    // Require height for weak 5-digit glues (avoids random product numbers).
    if (heightCm == null && glued.length <= 5) continue;

    const labelNum = match[1] && Number(match[1]) <= 8 ? match[1] : String(index);
    items.push({
      label: `Pallet ${labelNum}`,
      packType: 'pallet',
      lengthCm,
      widthCm,
      heightCm,
      weightKg
    });
    index += 1;
    if (items.length >= 8) break;
  }
  return items;
}

/** Two-number fragments like "453x90" / "153x90" when height OCR failed. */
function parsePartialDimensions(chunk) {
  const clean = String(chunk || '').replace(/[×*]/g, 'x');
  const match = clean.match(/([A-Za-z0-9]{1,4})\s*x\s*([A-Za-z0-9]{1,4})(?:\s*x\s*([A-Za-z0-9]{1,4}))?(?:\s*[-–:]?\s*([A-Za-z0-9]{1,4}))?/i);
  if (!match) return null;
  const lengthCm = ocrDimTokenToNumber(match[1], 'length');
  const widthCm = ocrDimTokenToNumber(match[2], 'width');
  const heightCm = match[3] ? ocrDimTokenToNumber(match[3], 'height') : null;
  let weightKg = match[4] ? ocrDimTokenToNumber(match[4], 'weight') : null;
  weightKg = maybeFixWeight(weightKg);
  if (!plausibleDim(lengthCm) || !plausibleDim(widthCm)) return null;
  if (heightCm != null && !plausibleDim(heightCm)) return null;
  return {
    lengthCm,
    widthCm,
    heightCm: heightCm || null,
    weightKg: plausibleWeight(weightKg) ? weightKg : null
  };
}

function parsePickingNoteText(raw) {
  const text = String(raw || '').replace(/\r/g, '\n');
  const flat = text.replace(/[ \t]+/g, ' ');

  const pickingNumber = bestMatch(flat, [
    /Pick\w*\s*No\.?\s*[:|]?\s*([A-Z0-9]{5,})/i,
    /\b(B\d{5,7})\b/i
  ], 'picking');

  let customerCode = bestMatch(flat, [
    /Customer\s*Code\s*[:|]?\s*([A-Z0-9&./\-]{2,12})/i
  ], 'customer');

  // Common Parisi OCR miss: E&SACT -> ESSACT / EASACT / CASACT
  if (/^(E+S?ACT|EASACT|ESSACT|CASACT|EASACT)$/i.test(customerCode)) {
    customerCode = 'E&SACT';
  }
  // HARSTA often lands beside the address as warSTA / warsTA
  if (!customerCode && /\b(?:warSTA|warsTA|HARSTA)\b/i.test(flat)) {
    customerCode = 'HARSTA';
  }

  const customerReference = bestMatch(flat, [
    /Customer\s*Reference\s*[:.|]?\s*([A-Z0-9&./\-]{2,20})/i,
    /Customer\s*Ref(?:erence|erenee)?\s*[:.|]?\s*([A-Z0-9&./\-]{2,20})/i
  ], 'ref');

  let soNumber = bestMatch(flat, [
    /(?:SO|S0|50)\s*Num\w*\s*[:.|]?\s*([A-Z0-9]{4,})/i,
    /\bSO\b\s*[:|]?\s*([A-Z0-9]{4,})/i
  ], 'so');
  soNumber = fixSoNumber(soNumber, pickingNumber);
  if (soNumber && !/^B?\d{5,7}$/i.test(soNumber)) soNumber = '';

  let deliverToAddress = '';
  const deliverMatch = text.match(
    /Deliver\s*to\s*[:.|]?\s*([\s\S]{8,260}?)(?=\n\s*(?:Picking\s*No|Date\s*:|Customer\s*C|Internal|Product\b|Qty|Quantity|Instructions)|$)/i
  );
  if (deliverMatch) {
    deliverToAddress = deliverMatch[1]
      .split('\n')
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .filter((line) => line && !/^(date|customer|so\b|\d{1,2}\/\d{1,2}\/\d{2,4})$/i.test(line))
      .slice(0, 4)
      .join(', ');
  }

  const rawItems = extractPackItems(flat);
  const items = rawItems.map(({ packType: itemType, ...rest }) => rest);
  let packType = detectPackType(flat, rawItems);

  const footerWeightRaw = firstMatch(flat, [
    /Weight\s*[:|]?\s*([A-Za-z0-9]{1,4})\s*(?:kg|kgs|k)?/i,
    /([A-Za-z0-9]{1,4})\s*kg\b/i
  ]);
  const footerWeightNum = ocrDimTokenToNumber(footerWeightRaw, 'weight');

  let dimensions = null;
  if (!items.length) {
    const footerDims = firstMatch(flat, [
      /Dimen\w*\s*[:.|]?\s*([A-Za-z0-9]{1,4}\s*[x×*]\s*[A-Za-z0-9]{1,4}\s*[x×*]\s*[A-Za-z0-9]{1,4})/i,
      /([A-Za-z0-9]{1,4}\s*[x×*]\s*[A-Za-z0-9]{1,4}\s*[x×*]\s*[A-Za-z0-9]{1,4})/i
    ]);
    dimensions = parseDimensionsChunk(footerDims);
    if (dimensions && plausibleWeight(footerWeightNum)) dimensions.weightKg = footerWeightNum;
  } else if (items.length === 1 && items[0].weightKg == null && plausibleWeight(footerWeightNum)) {
    items[0].weightKg = footerWeightNum;
  }

  let packCount = items.length || null;
  const countMatch = flat.match(/Box\s*\/\s*Pallet\s*\/\s*Skid[\s\S]{0,50}?(\d{1,2})\b/i)
    || flat.match(/\b(?:Pallet|Skid|Box)\b[\s\S]{0,12}?(\d{1,2})\b/i);
  if (countMatch && Number(countMatch[1]) > 0) {
    packCount = Number(countMatch[1]);
  }
  if (items.length) packCount = items.length;

  if (customerCode && (/^\d{1,2}[./]\d{1,2}/.test(customerCode) || customerCode === pickingNumber || customerCode === soNumber)) {
    customerCode = '';
  }

  return {
    pickingNumber,
    customerCode,
    customerReference,
    soNumber,
    deliverToAddress,
    packType,
    packCount: packCount || (items.length ? items.length : 1),
    items,
    dimensions
  };
}

async function recognizeRegion(worker, jpegBuffer, psm, whitelist) {
  const params = { tessedit_pageseg_mode: String(psm) };
  if (whitelist) params.tessedit_char_whitelist = whitelist;
  else params.tessedit_char_whitelist = '';
  await worker.setParameters(params);
  const dataUrl = `data:image/jpeg;base64,${jpegBuffer.toString('base64')}`;
  const result = await worker.recognize(dataUrl);
  return String(result?.data?.text || '').trim();
}

async function extractJpeg(resized, left, top, width, height, quality = 92) {
  const meta = await sharp(resized).metadata();
  const w = meta.width || 1;
  const h = meta.height || 1;
  const l = Math.max(0, Math.min(w - 1, Math.floor(left)));
  const t = Math.max(0, Math.min(h - 1, Math.floor(top)));
  const ww = Math.max(1, Math.min(w - l, Math.floor(width)));
  const hh = Math.max(1, Math.min(h - t, Math.floor(height)));
  return sharp(resized).extract({ left: l, top: t, width: ww, height: hh }).jpeg({ quality }).toBuffer();
}

/** Upscaled/high-contrast crop for handwritten pallet/skid/box lines. */
async function extractHandwritingJpeg(resized, left, top, width, height, outWidth, useThreshold) {
  const meta = await sharp(resized).metadata();
  const w = meta.width || 1;
  const h = meta.height || 1;
  const l = Math.max(0, Math.min(w - 1, Math.floor(left)));
  const t = Math.max(0, Math.min(h - 1, Math.floor(top)));
  const ww = Math.max(1, Math.min(w - l, Math.floor(width)));
  const hh = Math.max(1, Math.min(h - t, Math.floor(height)));
  let pipeline = sharp(resized)
    .extract({ left: l, top: t, width: ww, height: hh })
    .greyscale()
    .normalize()
    .linear(1.4, -32)
    .sharpen()
    .resize({ width: outWidth || Math.max(ww * 2, 1400), withoutEnlargement: false });
  if (useThreshold) pipeline = pipeline.threshold(165);
  return pipeline.jpeg({ quality: 95 }).toBuffer();
}

/**
 * Preprocess photo, OCR key regions, parse packing fields.
 * @param {string} imageDataUrl
 * @returns {Promise<{ text: string, fields: object }>}
 */
async function recognize(imageDataUrl) {
  const input = dataUrlToBuffer(imageDataUrl);
  const resized = await sharp(input)
    .rotate()
    .resize({ width: 1400, withoutEnlargement: true })
    .jpeg({ quality: 88 })
    .toBuffer();

  const meta = await sharp(resized).metadata();
  const w = meta.width || 1400;
  const h = meta.height || 1800;

  // Tight right table: Customer Code / Reference / SO
  const codesBand = await extractJpeg(resized, w * 0.52, h * 0.05, w * 0.46, h * 0.24, 95);
  // Wider top-right: Picking No.
  const pickingBand = await extractJpeg(resized, w * 0.42, 0, w * 0.56, h * 0.16, 92);
  // Deliver to
  const leftBand = await extractJpeg(resized, 0, h * 0.04, w * 0.55, h * 0.28, 90);
  // Printed footer labels + pen on Dimensions/Weight
  const footerBand = await extractHandwritingJpeg(resized, w * 0.28, h * 0.68, w * 0.70, h * 0.24, 1600, false);
  // Blank area above footer where multi-pallet pen notes are written
  const penBand = await extractHandwritingJpeg(resized, 0, h * 0.48, w * 0.78, h * 0.26, 2000, false);
  const penInk = await extractHandwritingJpeg(resized, 0, h * 0.50, w * 0.75, h * 0.22, 2000, true);

  const worker = await getWorker();
  const codesText = await recognizeRegion(worker, codesBand, 6);
  const pickingText = await recognizeRegion(worker, pickingBand, 4);
  const leftText = await recognizeRegion(worker, leftBand, 6);
  const footerText = await recognizeRegion(
    worker,
    footerBand,
    6,
    '0123456789xX*:.-abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ '
  );
  const penText = await recognizeRegion(
    worker,
    penBand,
    6,
    '0123456789xX*:.-abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ '
  );
  const penInkText = await recognizeRegion(
    worker,
    penInk,
    6,
    '0123456789xX*:.-PalletSkidBoxkgKG '
  );
  // Digit-focused pass for LxWxH / kg
  const penDigits = await recognizeRegion(worker, penInk, 11, '0123456789xX*:.- ');
  const footerDigits = await recognizeRegion(worker, footerBand, 7, '0123456789xX*:.- kgKGDimensionsWeight');

  // Full page only when key codes are still missing (keeps OCR under ~4s).
  let fullText = '';
  const early = parsePickingNoteText(`${codesText}\n${pickingText}\n${leftText}`);
  if (!early.pickingNumber || (!early.soNumber && !early.customerCode && !early.customerReference)) {
    fullText = await recognizeRegion(worker, resized, 3);
  }

  const text = [
    codesText,
    pickingText,
    leftText,
    footerText,
    footerDigits,
    penText,
    penInkText,
    penDigits,
    fullText
  ].filter(Boolean).join('\n');
  const fields = parsePickingNoteText(text);
  console.log('OCR packing fields:', {
    pickingNumber: fields.pickingNumber,
    customerCode: fields.customerCode,
    customerReference: fields.customerReference,
    soNumber: fields.soNumber,
    packType: fields.packType,
    packCount: fields.packCount,
    items: fields.items,
    dimensions: fields.dimensions,
    textLen: text.length
  });
  return { text, fields };
}

setTimeout(() => {
  warm().catch((error) => {
    console.warn('OCR warm-up skipped:', error.message || error);
  });
}, 1500);

module.exports = {
  recognize,
  warm,
  parsePickingNoteText
};
