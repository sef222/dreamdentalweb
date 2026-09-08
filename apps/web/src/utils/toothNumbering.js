// Comprehensive Tooth Numbering Utility supporting Quadrant (eg TL 4), Universal (ADA 1-32), FDI (ISO), and Palmer notation.

// FDI -> Quadrant Label (eg TR 1..8, TL 1..8, BL 1..8, BR 1..8, or TR A..E)
export function getToothQuadrantLabel(tooth) {
  const n = parseInt(tooth, 10);
  // Permanent Upper Right (Q1)
  if (n >= 11 && n <= 18) return `TR ${n - 10}`;
  // Permanent Upper Left (Q2)
  if (n >= 21 && n <= 28) return `TL ${n - 20}`;
  // Permanent Lower Left (Q3)
  if (n >= 31 && n <= 38) return `BL ${n - 30}`;
  // Permanent Lower Right (Q4)
  if (n >= 41 && n <= 48) return `BR ${n - 40}`;

  // Primary Upper Right (Q5)
  if (n >= 51 && n <= 55) return `TR ${String.fromCharCode(64 + (n - 50))}`;
  // Primary Upper Left (Q6)
  if (n >= 61 && n <= 65) return `TL ${String.fromCharCode(64 + (n - 60))}`;
  // Primary Lower Left (Q7)
  if (n >= 71 && n <= 75) return `BL ${String.fromCharCode(64 + (n - 70))}`;
  // Primary Lower Right (Q8)
  if (n >= 81 && n <= 85) return `BR ${String.fromCharCode(64 + (n - 80))}`;

  return `Tooth ${tooth}`;
}

// FDI -> Universal Number (ADA 1-32, Primary A-T)
export function getUniversalNumber(tooth) {
  const n = parseInt(tooth, 10);
  const universalMap = {
    // Upper Right (18 down to 11) -> 1 to 8
    18: "1", 17: "2", 16: "3", 15: "4", 14: "5", 13: "6", 12: "7", 11: "8",
    // Upper Left (21 to 28) -> 9 to 16
    21: "9", 22: "10", 23: "11", 24: "12", 25: "13", 26: "14", 27: "15", 28: "16",
    // Lower Left (38 down to 31) -> 17 to 24 (or 31 to 38: 31 is 24, 38 is 17)
    38: "17", 37: "18", 36: "19", 35: "20", 34: "21", 33: "22", 32: "23", 31: "24",
    // Lower Right (41 to 48) -> 25 to 32
    41: "25", 42: "26", 43: "27", 44: "28", 45: "29", 46: "30", 47: "31", 48: "32",

    // Primary Upper Right (55 down to 51) -> A to E
    55: "A", 54: "B", 53: "C", 52: "D", 51: "E",
    // Primary Upper Left (61 to 65) -> F to J
    61: "F", 62: "G", 63: "H", 64: "I", 65: "J",
    // Primary Lower Left (75 down to 71) -> K to O
    75: "K", 74: "L", 73: "M", 72: "N", 71: "O",
    // Primary Lower Right (81 to 85) -> P to T
    81: "P", 82: "Q", 83: "R", 84: "S", 85: "T",
  };
  return universalMap[n] || String(tooth);
}

// FDI -> Full Anatomical Name
export function getAnatomicalToothName(tooth) {
  const n = parseInt(tooth, 10);
  const types = {
    1: "Central Incisor",
    2: "Lateral Incisor",
    3: "Canine (Cuspid)",
    4: "First Premolar (Bicuspid)",
    5: "Second Premolar (Bicuspid)",
    6: "First Molar (6-yr molar)",
    7: "Second Molar (12-yr molar)",
    8: "Third Molar (Wisdom)",
  };
  const primaryTypes = {
    1: "Primary Central Incisor",
    2: "Primary Lateral Incisor",
    3: "Primary Canine",
    4: "Primary First Molar",
    5: "Primary Second Molar",
  };

  if (n >= 11 && n <= 18) return `Upper Right ${types[n - 10]}`;
  if (n >= 21 && n <= 28) return `Upper Left ${types[n - 20]}`;
  if (n >= 31 && n <= 38) return `Lower Left ${types[n - 30]}`;
  if (n >= 41 && n <= 48) return `Lower Right ${types[n - 40]}`;

  if (n >= 51 && n <= 55) return `Upper Right ${primaryTypes[n - 50]}`;
  if (n >= 61 && n <= 65) return `Upper Left ${primaryTypes[n - 60]}`;
  if (n >= 71 && n <= 75) return `Lower Left ${primaryTypes[n - 70]}`;
  if (n >= 81 && n <= 85) return `Lower Right ${primaryTypes[n - 80]}`;

  return `Tooth ${tooth}`;
}

// Full Header Line e.g. "TL 4 (Universal #12 • FDI 24) — Upper Left First Premolar"
export function getToothFullDescription(tooth) {
  const quad = getToothQuadrantLabel(tooth);
  const univ = getUniversalNumber(tooth);
  const name = getAnatomicalToothName(tooth);
  return `${quad} (Universal #${univ} • FDI ${tooth}) — ${name}`;
}
