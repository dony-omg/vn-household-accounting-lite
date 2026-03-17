/**
 * Minimal CSV parser that handles quoted fields and escaped quotes.
 * Avoids external dependencies.
 */

export function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        // Escaped quote inside quoted field
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export function parseCsv(content: string): string[][] {
  return content
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map(parseCsvLine);
}

/** Parse VND amount strings like "+1,000,000" or "1000000.00" or "(500,000)" */
export function parseVndAmount(raw: string): number {
  const cleaned = raw.replace(/[,\s]/g, '').replace(/\((.+)\)/, '-$1');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

/** Parse dates in common Vietnamese bank formats */
export function parseDate(raw: string): Date {
  const cleaned = raw.trim();

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = cleaned.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmyMatch) {
    return new Date(
      parseInt(dmyMatch[3]!, 10),
      parseInt(dmyMatch[2]!, 10) - 1,
      parseInt(dmyMatch[1]!, 10),
    );
  }

  // YYYY-MM-DD (ISO)
  const isoMatch = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return new Date(
      parseInt(isoMatch[1]!, 10),
      parseInt(isoMatch[2]!, 10) - 1,
      parseInt(isoMatch[3]!, 10),
    );
  }

  // DD.MM.YYYY
  const dotMatch = cleaned.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (dotMatch) {
    return new Date(
      parseInt(dotMatch[3]!, 10),
      parseInt(dotMatch[2]!, 10) - 1,
      parseInt(dotMatch[1]!, 10),
    );
  }

  const fallback = new Date(cleaned);
  if (!isNaN(fallback.getTime())) return fallback;

  throw new Error(`Cannot parse date: "${raw}"`);
}
