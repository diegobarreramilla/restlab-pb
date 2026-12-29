import { describe, it, expect } from '@jest/globals';
import openApiToRoutejay from '../../src/openapi/openapi-to-routejay';

// Thirty models of ten fields each, every field the next model: a file of a few KB that describes 10^30 values.
const chainedSchemas = () => {
  const schemas = { Model30: { type: 'string' } };
  for (let index = 0; index < 30; index += 1) {
    const properties = {};
    for (let field = 0; field < 10; field += 1) properties[`field${field}`] = { $ref: `#/components/schemas/Model${index + 1}` };
    schemas[`Model${index}`] = { type: 'object', properties };
  }
  return schemas;
};

const specWith = (contentType) => ({
  openapi: '3.0.0',
  info: { title: 'Bomb', version: '1' },
  servers: [{ url: 'http://localhost' }],
  paths: {
    '/bomb': {
      post: {
        requestBody: { content: { [contentType]: { schema: { $ref: '#/components/schemas/Model0' } } } },
        responses: { 200: { description: 'ok', content: { [contentType]: { schema: { $ref: '#/components/schemas/Model0' } } } } }
      }
    }
  },
  components: { schemas: chainedSchemas() }
});

describe('an OpenAPI file whose models multiply', () => {
  it.each(['application/json', 'application/xml', 'application/x-www-form-urlencoded'])('is imported with a body of a bounded size: %s', (contentType) => {
    const collection = openApiToRoutejay(specWith(contentType));
    expect(JSON.stringify(collection).length).toBeLessThan(20 * 1024 * 1024);
  });
});
