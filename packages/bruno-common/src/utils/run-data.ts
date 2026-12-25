/**
 * The data of a run: a CSV or JSON file whose rows are the variables of each iteration. The app and the CLI read it
 * with this, so the same file gives the same iterations in both.
 */

export type RunDataRow = Record<string, unknown>;

export interface RunData {
  columns: string[];
  rows: RunDataRow[];
}

export type RunDataErrorCode = 'EMPTY' | 'UNCLOSED_QUOTE' | 'EMPTY_COLUMN' | 'REPEATED_COLUMN' | 'EXTRA_VALUES' | 'INVALID_JSON' | 'NOT_A_LIST';

/** Carries a code and its values, so that the app can say it in the user's language. */
export class RunDataError extends Error {
  readonly code: RunDataErrorCode;
  readonly values: Record<string, string | number>;

  constructor(code: RunDataErrorCode, message: string, values: Record<string, string | number> = {}) {
    super(message);
    this.name = 'RunDataError';
    this.code = code;
    this.values = values;
  }
}

// A spreadsheet writes `;` where the comma is the decimal separator
const DELIMITERS = [',', ';', '\t'];

const findDelimiter = (text: string): string => {
  const counts = new Map(DELIMITERS.map((delimiter) => [delimiter, 0]));
  let quoted = false;
  for (const character of text) {
    if (character === '"') quoted = !quoted;
    else if (!quoted && (character === '\n' || character === '\r')) break;
    else if (!quoted && counts.has(character)) counts.set(character, (counts.get(character) as number) + 1);
  }
  return DELIMITERS.reduce((best, delimiter) => ((counts.get(delimiter) as number) > (counts.get(best) as number) ? delimiter : best));
};

interface Line {
  number: number;
  values: string[];
}

const readLines = (text: string): Line[] => {
  const delimiter = findDelimiter(text);
  const lines: Line[] = [];
  let line: Line = { number: 1, values: [] };
  let value = '';
  let quoted = false;
  let quoteLine = 1;
  let lineNumber = 1;

  const endLine = () => {
    line.values.push(value);
    value = '';
    // A blank line is not a row
    if (line.values.length > 1 || line.values[0].trim()) lines.push(line);
  };

  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (character === '\n') lineNumber++;
    if (quoted) {
      if (character !== '"') value += character;
      else if (text[index + 1] === '"') {
        value += '"';
        index++;
      } else quoted = false;
    } else if (character === '"' && !value.trim()) {
      quoted = true;
      quoteLine = lineNumber;
      value = '';
    } else if (character === delimiter) {
      line.values.push(value);
      value = '';
    } else if (character === '\n') {
      endLine();
      line = { number: lineNumber, values: [] };
    } else if (character === '\r' && (text[index + 1] === '\n' || index === text.length - 1)) {
      continue;
    } else value += character;
  }
  if (quoted) throw new RunDataError('UNCLOSED_QUOTE', `Line ${quoteLine}: a quote is never closed`, { line: quoteLine });
  endLine();
  return lines;
};

const toRow = (entries: [string, unknown][]): RunDataRow => Object.fromEntries(entries.filter(([name]) => name !== '__proto__'));

const parseCsv = (text: string): RunData => {
  const [header, ...lines] = readLines(text);
  if (!header) throw new RunDataError('EMPTY', 'The file has no rows');

  const columns = header.values.map((name) => name.trim());
  columns.forEach((name, index) => {
    if (!name) throw new RunDataError('EMPTY_COLUMN', `Column ${index + 1} has no name in the first line`, { column: index + 1 });
    if (columns.indexOf(name) !== index) throw new RunDataError('REPEATED_COLUMN', `The column "${name}" is repeated`, { name });
  });

  const rows = lines.map(({ number, values }) => {
    // A spreadsheet can end its lines with separators that hold nothing
    if (values.slice(columns.length).some((value) => value.trim())) {
      throw new RunDataError('EXTRA_VALUES', `Line ${number} has ${values.length} values for ${columns.length} columns`, { line: number, values: values.length, columns: columns.length });
    }
    return toRow(columns.map((name, index) => [name, values[index] ?? '']));
  });
  return { columns, rows };
};

const parseJson = (text: string): RunData => {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw new RunDataError('INVALID_JSON', `The file is not valid JSON: ${(error as Error).message}`, { reason: (error as Error).message });
  }
  if (!Array.isArray(data) || !data.every((row) => row && typeof row === 'object' && !Array.isArray(row))) {
    throw new RunDataError('NOT_A_LIST', 'The JSON must be a list of objects, one per iteration');
  }
  const rows = data.map((row) => toRow(Object.entries(row)));
  return { columns: [...new Set(rows.flatMap((row) => Object.keys(row)))], rows };
};

export const parseRunData = (text: string, format: 'csv' | 'json'): RunData => {
  const clean = text.replace(/^\uFEFF/, '');
  const data = format === 'json' ? parseJson(clean) : parseCsv(clean);
  if (!data.rows.length) throw new RunDataError('EMPTY', 'The file has no rows');
  return data;
};

export const isValidIterationCount = (count: unknown): count is number => Number.isInteger(count) && (count as number) > 0;

/**
 * The variables each iteration starts with: a row each, or none when there is only a count. With both, the count
 * runs just the first rows. It never repeats rows to reach a larger number.
 */
export const planIterations = ({ rows, count }: { rows?: RunDataRow[] | null; count?: number | null }): RunDataRow[] => {
  if (rows?.length) return isValidIterationCount(count) ? rows.slice(0, count) : rows;
  return Array.from({ length: isValidIterationCount(count) ? count : 1 }, () => ({}));
};
