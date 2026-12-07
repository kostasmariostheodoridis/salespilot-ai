import { parse } from 'csv-parse/sync';
import { leadInput } from './lead-validation';

export const csvFields = [
  'firstName', 'lastName', 'email', 'phone', 'company', 'source', 'priority',
  'estimatedValue', 'energyProvider', 'contractExpiresOn', 'monthlyEnergyCost', 'contactAllowed',
] as const;

export function importCsv(content: string) {
  const records = parse(content, { bom: true, skip_empty_lines: true, max_record_size: 16_384 }) as string[][];
  const header = records.shift();
  if (!header || header.length !== csvFields.length || csvFields.some((field, index) => field !== header[index]))
    throw new Error('Use the exact CSV header from the export.');
  if (records.length > 500) throw new Error('Import at most 500 leads at once.');
  return records.map((row, index) => {
    const data = Object.fromEntries(csvFields.map((field, column) => [field, row[column]]));
    const consent = data.contactAllowed.toLowerCase();
    if (!['true', 'false', ''].includes(consent)) throw new Error(`Invalid contact permission in CSV record ${index + 2}.`);
    const parsed = leadInput.safeParse({ ...data, assignedTo: '', contactAllowed: consent === 'true' ? 'on' : undefined });
    if (!parsed.success) throw new Error(`Invalid lead fields in CSV record ${index + 2}.`);
    return parsed.data;
  });
}

function cell(value: unknown) {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[\p{White_Space}\p{Cf}]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function exportCsv(leads: ReadonlyArray<Record<typeof csvFields[number], unknown>>) {
  return '\uFEFF' + [csvFields.join(','), ...leads.map(lead => csvFields.map(field => cell(lead[field])).join(','))].join('\r\n') + '\r\n';
}
