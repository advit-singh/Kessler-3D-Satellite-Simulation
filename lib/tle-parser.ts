/**
 * TLE catalog parser — converts raw 3-line TLE text into typed TLEObject[].
 * Source: docs/03-feature-inventory.md F-01, docs/12-risk-edge-cases.md DR-01
 *
 * WHY skip-on-error: A single corrupt record should not discard the entire
 * catalog. The parser validates each record independently and collects errors.
 */

import { TLEParseError } from "@/lib/errors";

import type { ObjectType, OperationalStatus, TLEObject } from "@/types";

type ParseResult = {
  objects: TLEObject[];
  errors: TLEParseError[];
};

/**
 * Validates a TLE line checksum (modulo 10).
 * Each digit contributes its value; '-' counts as 1; all others as 0.
 * The last digit is the checksum itself.
 */
function validateChecksum(line: string): boolean {
  let sum = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const char = line[i];
    if (char !== undefined && char >= "0" && char <= "9") {
      sum += parseInt(char, 10);
    } else if (char === "-") {
      sum += 1;
    }
  }
  const expected = sum % 10;
  const actual = parseInt(line[line.length - 1] ?? "", 10);
  return expected === actual;
}

/**
 * Extracts NORAD ID from TLE line 1 or line 2.
 */
function extractNoradId(line: string): number {
  return parseInt(line.substring(2, 7).trim(), 10);
}

/**
 * Extracts COSPAR ID (international designator) from TLE line 1.
 */
function extractCosparId(line1: string): string {
  return line1.substring(9, 17).trim();
}

/**
 * Extracts launch year from COSPAR ID.
 * WHY from COSPAR: More reliable than epoch year for launch year extraction.
 */
function extractLaunchYear(cosparId: string): number {
  if (cosparId.length < 2) return 0;
  const yearStr = cosparId.substring(0, 2);
  const yearNum = parseInt(yearStr, 10);
  if (isNaN(yearNum)) return 0;
  /* Two-digit year: 57-99 → 1957-1999, 00-56 → 2000-2056 */
  return yearNum >= 57 ? 1900 + yearNum : 2000 + yearNum;
}

/**
 * Infers object type from the name string.
 * WHY heuristic: Celestrak TLE text does not include an explicit type field.
 */
function inferObjectType(name: string): ObjectType {
  const upper = name.toUpperCase();
  if (upper.includes("DEB") || upper.includes("DEBRIS")) return "DEBRIS";
  if (
    upper.includes("R/B") ||
    upper.includes("ROCKET") ||
    upper.includes("AKM")
  )
    return "ROCKET_BODY";
  if (upper.includes("OBJ") && upper.includes("UNKNOWN")) return "UNKNOWN";
  return "PAYLOAD";
}

/**
 * Infers operational status from object type and name.
 * WHY heuristic: Celestrak TLE text does not include status.
 */
function inferOperationalStatus(
  name: string,
  type: ObjectType,
): OperationalStatus {
  if (type === "DEBRIS") return "NON-OPERATIONAL";
  if (type === "ROCKET_BODY") return "NON-OPERATIONAL";
  if (name.toUpperCase().includes("DEFUNCT")) return "NON-OPERATIONAL";
  if (type === "PAYLOAD") return "OPERATIONAL";
  return "UNKNOWN";
}

/**
 * Infers country/org code from COSPAR ID and name.
 * WHY best-effort: Full SATCAT mapping is not available from TLE alone.
 */
function inferCountry(name: string, cosparId: string): string {
  const upper = name.toUpperCase();
  if (
    upper.includes("STARLINK") ||
    upper.includes("IRIDIUM") ||
    upper.includes("GPS")
  )
    return "USA";
  if (upper.includes("COSMOS") || upper.includes("FENGYUN")) return "CIS";
  if (upper.includes("ISS")) return "ISS";
  /* Fallback: use COSPAR prefix as hint, but default to UNK */
  if (cosparId.length > 0) return "UNK";
  return "UNK";
}

/**
 * Parses raw 3-line TLE catalog text into structured TLEObject array.
 *
 * Format: name\nline1\nline2\n repeating. Blank lines between groups allowed.
 *
 * WHY catastrophic failure guard: If >50% of records fail parsing,
 * the source format may have changed (DR-01). Throw to trigger fallback.
 */
export function parseTLECatalog(raw: string): ParseResult {
  const objects: TLEObject[] = [];
  const errors: TLEParseError[] = [];

  if (!raw.trim()) {
    return { objects, errors };
  }

  /* Split into lines and filter empty lines */
  const lines = raw.split("\n").map((l) => l.trimEnd());
  let totalRecords = 0;
  let i = 0;

  while (i < lines.length) {
    /* Skip blank lines */
    const currentLine = lines[i];
    if (currentLine === undefined || currentLine.trim() === "") {
      i++;
      continue;
    }

    /* Detect whether current line is line-1 (starts with "1 ") or a name */
    const nextLine = lines[i + 1];
    const thirdLine = lines[i + 2];

    let nameLine: string;
    let line1: string;
    let line2: string;

    if (currentLine.startsWith("1 ") && nextLine?.startsWith("2 ")) {
      /* Two-line format (no name line) */
      nameLine = "";
      line1 = currentLine;
      line2 = nextLine;
      i += 2;
    } else if (nextLine?.startsWith("1 ") && thirdLine?.startsWith("2 ")) {
      /* Three-line format (name + line1 + line2) */
      nameLine = currentLine;
      line1 = nextLine;
      line2 = thirdLine;
      i += 3;
    } else {
      /* Unrecognized format — skip this line */
      i++;
      continue;
    }

    totalRecords++;

    /* Validate line lengths (should be 69 chars each) */
    if (line1.length < 69 || line2.length < 69) {
      errors.push(
        new TLEParseError(
          i,
          line1,
          `Invalid line length: line1=${line1.length}, line2=${line2.length}. Expected 69.`,
        ),
      );
      continue;
    }

    /* Validate checksums */
    if (!validateChecksum(line1)) {
      errors.push(
        new TLEParseError(i, line1, `Checksum validation failed for line 1`),
      );
      continue;
    }

    if (!validateChecksum(line2)) {
      errors.push(
        new TLEParseError(i, line2, `Checksum validation failed for line 2`),
      );
      continue;
    }

    /* Validate NORAD ID match between line 1 and line 2 */
    const noradId1 = extractNoradId(line1);
    const noradId2 = extractNoradId(line2);

    if (noradId1 !== noradId2) {
      errors.push(
        new TLEParseError(
          i,
          line1,
          `NORAD ID mismatch: line1=${noradId1}, line2=${noradId2}`,
        ),
      );
      continue;
    }

    const noradId = noradId1;
    const cosparId = extractCosparId(line1);
    const name = nameLine.trim() || `OBJECT ${noradId}`;
    const type = inferObjectType(name);
    const operationalStatus = inferOperationalStatus(name, type);
    const country = inferCountry(name, cosparId);
    const launchYear = extractLaunchYear(cosparId);

    objects.push({
      noradId,
      name,
      tle1: line1.substring(0, 69),
      tle2: line2.substring(0, 69),
      type,
      country,
      launchYear,
      cosparId,
      operationalStatus,
    });
  }

  /* Catastrophic failure guard (DR-01) */
  if (totalRecords > 0 && errors.length / totalRecords > 0.5) {
    throw new TLEParseError(
      0,
      "",
      `Catastrophic parse failure: ${Math.round((errors.length / totalRecords) * 100)}% ` +
        `of ${totalRecords} records invalid. Possible format change.`,
    );
  }

  return { objects, errors };
}
