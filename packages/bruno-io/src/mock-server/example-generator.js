import { mockDataFunctions } from '@usebruno/common';

const randomInteger = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

const randomNumber = (min, max) => Math.round((min + Math.random() * (max - min)) * 100) / 100;

// A range with one end missing gets one that does not contradict the other.
const rangeOf = ({ minimum, maximum }) => {
  const hasMin = typeof minimum === 'number';
  const hasMax = typeof maximum === 'number';
  const min = hasMin ? minimum : Math.min(1, hasMax ? maximum : 1);
  return { min, max: hasMax ? maximum : Math.max(100, min + 100) };
};

const schemaToExample = (schema, spec = null, depth = 0, refStack = new Set()) => {
  if (!schema || depth > 8) return null;

  const resolvedSchema = spec ? resolveOpenApiSchema(spec, schema, refStack) : schema;
  if (!resolvedSchema) return null;

  if (resolvedSchema.example !== undefined) return resolvedSchema.example;
  if (resolvedSchema.default !== undefined) return resolvedSchema.default;
  if (Array.isArray(resolvedSchema.enum) && resolvedSchema.enum.length) return resolvedSchema.enum[0];

  const type = Array.isArray(resolvedSchema.type) ? resolvedSchema.type[0] : resolvedSchema.type;

  if (type === 'object' || resolvedSchema.properties) {
    const result = {};
    for (const [key, value] of Object.entries(resolvedSchema.properties || {})) {
      result[key] = schemaToExample(value, spec, depth + 1, new Set(refStack));
    }
    return result;
  }

  if (type === 'array') {
    const itemCount = Math.max(resolvedSchema.minItems || 2, 1);
    const items = [];
    for (let i = 0; i < Math.min(itemCount, 5); i += 1) {
      items.push(schemaToExample(resolvedSchema.items || {}, spec, depth + 1, new Set(refStack)));
    }
    return items;
  }

  return generatePrimitiveExample(resolvedSchema, type);
};

const decodePointerSegment = (segment) => {
  let decoded = segment;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    // Not percent-encoded: the segment is used as written.
  }
  return decoded.replace(/~1/g, '/').replace(/~0/g, '~');
};

const resolveOpenApiRef = (spec, ref) => {
  if (typeof ref !== 'string' || !ref.startsWith('#/')) {
    return null;
  }

  return ref.slice(2).split('/').reduce((current, segment) => (
    current === null || current === undefined ? null : current[decodePointerSegment(segment)]
  ), spec);
};

/** Any object of the description (a response, an example, a header, a path) with its `$ref` followed. */
const dereference = (spec, node) => {
  const seen = new Set();
  let current = node;

  while (current && typeof current === 'object' && current.$ref) {
    if (seen.has(current.$ref)) {
      return null;
    }
    seen.add(current.$ref);
    current = resolveOpenApiRef(spec, current.$ref);
  }

  return current ?? null;
};

const resolveOpenApiSchema = (spec, schema, refStack = new Set()) => {
  if (!schema || typeof schema !== 'object') {
    return schema;
  }

  if (schema.$ref) {
    if (!spec || refStack.has(schema.$ref)) {
      return null;
    }

    refStack.add(schema.$ref);
    const target = resolveOpenApiRef(spec, schema.$ref);
    return resolveOpenApiSchema(spec, target, refStack);
  }

  if (Array.isArray(schema.allOf) && schema.allOf.length) {
    const merged = { type: 'object', properties: {}, required: [] };

    for (const part of schema.allOf) {
      const resolved = resolveOpenApiSchema(spec, part, new Set(refStack));
      if (!resolved) {
        continue;
      }

      if (resolved.properties) {
        merged.properties = { ...merged.properties, ...resolved.properties };
        merged.required = [...merged.required, ...(resolved.required || [])];
      }

      if (resolved.type && !merged.type) {
        merged.type = resolved.type;
      }

      if (resolved.items && !merged.items) {
        merged.items = resolved.items;
      }
    }

    return merged;
  }

  if (Array.isArray(schema.oneOf) && schema.oneOf.length) {
    return resolveOpenApiSchema(spec, schema.oneOf[0], refStack);
  }

  if (Array.isArray(schema.anyOf) && schema.anyOf.length) {
    return resolveOpenApiSchema(spec, schema.anyOf[0], refStack);
  }

  return schema;
};

const generateString = (format) => {
  switch (format) {
    case 'date-time':
      return new Date().toISOString();
    case 'date':
      return new Date().toISOString().slice(0, 10);
    case 'email':
      return mockDataFunctions.randomEmail();
    case 'uuid':
      return mockDataFunctions.randomUUID();
    case 'uri':
      return mockDataFunctions.randomUrl();
    case 'password':
      return mockDataFunctions.randomPassword();
    default:
      return mockDataFunctions.randomWords();
  }
};

const generatePrimitiveExample = (schema, type) => {
  const { min, max } = rangeOf(schema);

  switch (type) {
    case 'integer':
      return randomInteger(Math.ceil(min), Math.floor(max));
    case 'number':
      return randomNumber(min, max);
    case 'boolean':
      return mockDataFunctions.randomBoolean();
    case 'string':
      return generateString(schema.format);
    default:
      return null;
  }
};

export { schemaToExample, dereference };
