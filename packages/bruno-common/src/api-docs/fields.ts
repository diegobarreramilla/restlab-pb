export interface JsonField {
  path: string;
  type: string;
  example: string;
}

const MAX_FIELDS = 200;

const typeOf = (value: unknown): string => {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return Number.isInteger(value) ? 'integer' : typeof value;
};

export const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    // `{"id": {{userId}}}` is valid for the app: the variable is not quoted
    try {
      return JSON.parse(text.replace(/("(?:[^"\\]|\\.)*")|\{\{[^{}]+\}\}/g, (all, string) => string ?? 'null'));
    } catch {
      return undefined;
    }
  }
};

/** The fields of a JSON text, read from the text itself: names and types, with every item of a list as one */
export const fieldsOf = (text: string): JsonField[] => {
  const root = parseJson(text);
  if (!root || typeof root !== 'object') return [];
  const fields = new Map<string, { types: Set<string>; example: string }>();

  const visit = (value: unknown, path: string) => {
    if (fields.size >= MAX_FIELDS) return;
    if (path) {
      const field = fields.get(path) ?? { types: new Set<string>(), example: '' };
      field.types.add(typeOf(value));
      if (!field.example && value !== null && typeof value !== 'object') field.example = String(value);
      fields.set(path, field);
    }
    if (Array.isArray(value)) value.slice(0, 20).forEach((entry) => entry && typeof entry === 'object' && visitEntries(entry, `${path}[]`));
    else if (value && typeof value === 'object') visitEntries(value, path);
  };
  const visitEntries = (value: object, path: string) => {
    if (Array.isArray(value)) return visit(value, path);
    Object.entries(value).forEach(([key, child]) => visit(child, path ? `${path}.${key}` : key));
  };
  visit(root, '');

  return [...fields].map(([path, { types, example }]) => ({ path, type: [...types].join(' | '), example }));
};
