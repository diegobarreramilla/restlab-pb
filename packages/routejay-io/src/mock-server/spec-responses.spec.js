import { buildMockResponsesFromSpec, convertOpenApiPath } from './spec-responses';
import { schemaToExample } from './example-generator';

const beeceptorProductSchema = {
  type: 'object',
  required: ['id', 'name', 'price', 'stock', 'category'],
  properties: {
    id: { type: 'string', format: 'uuid', example: 'eda5cbc1-a615-4da5-ae73-4a33a9acfb6a' },
    name: { type: 'string', example: 'Worry Management' },
    description: { type: 'string', example: 'Mr street sell would civil.' },
    price: { type: 'number', format: 'float', example: 91.37 },
    category: { type: 'string', example: 'wrong' },
    image_url: { type: 'string', format: 'uri', example: 'https://dummyimage.com/766x809' },
    stock: { type: 'integer', example: 94 },
    created_at: { type: 'string', format: 'date-time' },
    updated_at: { type: 'string', format: 'date-time' }
  }
};

describe('mock-spec-routes', () => {
  it('converts OpenAPI path params to route params', () => {
    expect(convertOpenApiPath('/users/{userId}/pets/{petId}')).toBe('/users/:userId/pets/:petId');
  });

  it('generates faker-backed values when schema has no inline examples', () => {
    const spec = {
      openapi: '3.1.0',
      components: {
        schemas: {
          Product: {
            type: 'object',
            properties: {
              id: { type: 'string', format: 'uuid' },
              name: { type: 'string' },
              price: { type: 'number', format: 'float' }
            }
          }
        }
      },
      paths: {
        '/products': {
          get: {
            responses: {
              200: {
                content: {
                  'application/json': {
                    schema: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/Product' }
                    }
                  }
                }
              }
            }
          }
        }
      }
    };

    const example = schemaToExample({
      type: 'array',
      items: { $ref: '#/components/schemas/Product' }
    }, spec);

    expect(Array.isArray(example)).toBe(true);
    expect(example[0].id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(typeof example[0].name).toBe('string');
    expect(example[0].name.length).toBeGreaterThan(0);
    expect(typeof example[0].price).toBe('number');
  });

  it('builds mock response records from OpenAPI spec paths', () => {
    const responses = buildMockResponsesFromSpec({
      openapi: '3.0.0',
      paths: {
        '/pets': {
          get: {
            summary: 'List pets',
            responses: {
              200: {
                description: 'OK',
                content: {
                  'application/json': {
                    schema: { type: 'object' }
                  }
                }
              }
            }
          }
        }
      }
    }, { generateFromSchema: true });

    expect(responses).toHaveLength(1);
    expect(responses[0].name).toBe('List pets');
    expect(responses[0].request.method).toBe('GET');
    expect(responses[0].request.url).toBe('/pets');
    expect(responses[0].rules.conditions).toEqual([]);
  });

  it('creates separate mock responses for each operation status code', () => {
    const responses = buildMockResponsesFromSpec({
      openapi: '3.1.0',
      paths: {
        '/auth/login': {
          post: {
            summary: 'Login and get access token',
            responses: {
              200: {
                description: 'Authenticated successfully'
              },
              401: {
                description: 'Unauthorized'
              }
            }
          }
        }
      }
    });

    expect(responses).toHaveLength(2);
    expect(responses[0].name).toBe('Login and get access token (200 Authenticated successfully)');
    expect(responses[0].response.status).toBe(200);
    expect(responses[1].name).toBe('Login and get access token (401 Unauthorized)');
    expect(responses[1].response.status).toBe(401);
    expect(responses[0].request.url).toBe('/auth/login');
    expect(responses[1].request.url).toBe('/auth/login');
  });

  it('uses empty JSON bodies when schema generation is disabled', () => {
    const responses = buildMockResponsesFromSpec({
      openapi: '3.1.0',
      components: {
        schemas: {
          Product: beeceptorProductSchema
        }
      },
      paths: {
        '/products': {
          get: {
            summary: 'List products',
            responses: {
              200: {
                content: {
                  'application/json': {
                    schema: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/Product' }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }, { generateFromSchema: false });

    expect(responses[0].response.body.content).toBe('{}');
  });

  describe('Swagger 2.0 specs', () => {
    const swaggerSpec = (response) => ({
      swagger: '2.0',
      info: { title: 'Pets', version: '1.0.0' },
      definitions: {
        Pet: { type: 'object', properties: { name: { type: 'string', example: 'Rex' } } }
      },
      paths: { '/pets': { get: { responses: { 200: { description: 'OK', ...response } } } } }
    });

    it('uses the response example as the body', () => {
      const responses = buildMockResponsesFromSpec(swaggerSpec({
        examples: { 'application/json': { name: 'Fido' } }
      }));

      expect(JSON.parse(responses[0].response.body.content)).toEqual({ name: 'Fido' });
    });

    it('serves an XML example with its declared content type', () => {
      const responses = buildMockResponsesFromSpec(swaggerSpec({
        examples: { 'application/xml': '<pet><name>Fido</name></pet>' }
      }));

      expect(responses[0].response.body.content).toBe('<pet><name>Fido</name></pet>');
      expect(responses[0].response.headers[0].value).toBe('application/xml');
    });

    it('builds an empty JSON body when a response has no example and no schema', () => {
      const responses = buildMockResponsesFromSpec(swaggerSpec({}));

      expect(responses).toHaveLength(1);
      expect(responses[0].request).toEqual(expect.objectContaining({ method: 'GET', url: '/pets' }));
      expect(responses[0].response.body.content).toBe('{}');
      expect(responses[0].response.headers[0].value).toBe('application/json');
    });

    it('generates the body from a schema that references #/definitions', () => {
      const responses = buildMockResponsesFromSpec(swaggerSpec({
        schema: { type: 'array', items: { $ref: '#/definitions/Pet' } }
      }), { generateFromSchema: true });

      expect(JSON.parse(responses[0].response.body.content)).toEqual([{ name: 'Rex' }, { name: 'Rex' }]);
    });
  });

  describe('JSON media types', () => {
    const oas3Response = (content) => buildMockResponsesFromSpec({
      openapi: '3.0.0',
      paths: { '/status': { get: { responses: { 200: { content } } } } }
    }, { generateFromSchema: true })[0].response;

    it('keeps a JSON variant media type such as application/problem+json', () => {
      const response = oas3Response({ 'application/problem+json': { example: { title: 'Not found' } } });

      expect(response.headers[0].value).toBe('application/problem+json');
      expect(JSON.parse(response.body.content)).toEqual({ title: 'Not found' });
    });

    it('encodes a plain string example as a JSON string', () => {
      const response = oas3Response({ 'application/json': { example: 'ready' } });

      expect(response.headers[0].value).toBe('application/json');
      expect(JSON.parse(response.body.content)).toBe('ready');
    });

    it('does not double-encode a string example that is already JSON text', () => {
      const response = oas3Response({ 'application/json': { example: '{"id": 1}' } });

      expect(JSON.parse(response.body.content)).toEqual({ id: 1 });
    });

    it('encodes a value generated from a string schema as a JSON string', () => {
      const response = oas3Response({ 'application/json': { schema: { type: 'string', example: 'ok' } } });

      expect(response.headers[0].value).toBe('application/json');
      expect(JSON.parse(response.body.content)).toBe('ok');
    });
  });

  describe('Swagger 2.0 produces for schema-only responses', () => {
    const responses = buildMockResponsesFromSpec({
      swagger: '2.0',
      info: { title: 'Pets', version: '1.0.0' },
      produces: ['application/xml'],
      paths: {
        '/pets': {
          get: {
            produces: ['application/vnd.api+json'],
            responses: { 200: { description: 'OK', schema: { type: 'object', properties: { id: { type: 'integer', example: 1 } } } } }
          },
          post: {
            responses: { 201: { description: 'Created', schema: { type: 'object', properties: { id: { type: 'integer', example: 2 } } } } }
          }
        }
      }
    }, { generateFromSchema: true });
    const byMethod = (method) => responses.find((record) => record.request.method === method).response;

    it('uses the operation produces over the spec-level produces', () => {
      expect(byMethod('GET').headers[0].value).toBe('application/vnd.api+json');
      expect(JSON.parse(byMethod('GET').body.content)).toEqual({ id: 1 });
    });

    it('serves JSON generated for an inherited XML produces as application/json', () => {
      expect(byMethod('POST').headers[0].value).toBe('application/json');
      expect(JSON.parse(byMethod('POST').body.content)).toEqual({ id: 2 });
    });
  });

  it('serves an OpenAPI 3 XML example with its declared content type', () => {
    const responses = buildMockResponsesFromSpec({
      openapi: '3.0.0',
      paths: { '/pets': { get: { responses: { 200: { content: { 'application/xml': { example: '<pet/>' } } } } } } }
    });

    expect(responses[0].response.body.content).toBe('<pet/>');
    expect(responses[0].response.headers[0].value).toBe('application/xml');
  });

  it('generates faker-backed bodies when schema generation is enabled', () => {
    const responses = buildMockResponsesFromSpec({
      openapi: '3.1.0',
      components: {
        schemas: {
          Product: beeceptorProductSchema
        }
      },
      paths: {
        '/products': {
          get: {
            summary: 'List products',
            responses: {
              200: {
                content: {
                  'application/json': {
                    schema: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/Product' }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }, { generateFromSchema: true });

    const body = JSON.parse(responses[0].response.body.content);
    expect(Array.isArray(body)).toBe(true);
    expect(body[0].name).toBe('Worry Management');
  });

  describe('descriptions as teams write them', () => {
    const responsesOf = (spec, options = { generateFromSchema: true }) => buildMockResponsesFromSpec({ openapi: '3.0.3', ...spec }, options);
    const bodyOf = (response) => JSON.parse(response.response.body.content);

    it('follows the references of responses, examples and paths', () => {
      const responses = responsesOf({
        components: {
          responses: {
            Pet: { description: 'A pet', content: { 'application/json': { examples: { rex: { $ref: '#/components/examples/Rex' } } } } },
            Missing: { description: 'Not Found', content: { 'application/json': { example: { code: 'missing' } } } }
          },
          examples: { Rex: { value: { name: 'Rex' } } }
        },
        paths: {
          '/pets/{id}': { get: { responses: { 200: { $ref: '#/components/responses/Pet' }, 404: { $ref: '#/components/responses/Missing' } } } },
          '/animals/{id}': { $ref: '#/paths/~1pets~1{id}' }
        }
      });

      expect(responses.map(({ request, response }) => [request.url, response.status, response.statusText])).toEqual([
        ['/pets/:id', 200, 'A pet'], ['/pets/:id', 404, 'Not Found'], ['/animals/:id', 200, 'A pet'], ['/animals/:id', 404, 'Not Found']
      ]);
      expect(bodyOf(responses[0])).toEqual({ name: 'Rex' });
      expect(bodyOf(responses[1])).toEqual({ code: 'missing' });
    });

    it('survives references that go round in circles or point nowhere', () => {
      const responses = responsesOf({
        components: { responses: { A: { $ref: '#/components/responses/B' }, B: { $ref: '#/components/responses/A' } } },
        paths: { '/a': { get: { responses: { 200: { $ref: '#/components/responses/A' } } } }, '/b': { get: { responses: { 200: { $ref: '#/nowhere' } } } } }
      });
      expect(responses.map(({ response }) => response.body.content)).toEqual(['{}', '{}']);
    });

    it.each([
      ['an absolute server', { servers: [{ url: 'https://api.test/v1/' }] }, '/v1/pets'],
      ['a relative server', { servers: [{ url: '/v2' }] }, '/v2/pets'],
      ['a server with variables', { servers: [{ url: 'https://{region}.test/{base}', variables: { region: { default: 'eu' }, base: { default: 'v3' } } }] }, '/v3/pets'],
      ['a server without a path', { servers: [{ url: 'https://api.test' }] }, '/pets'],
      ['an OpenAPI 2 base path', { basePath: '/v4' }, '/v4/pets'],
      ['no server', {}, '/pets']
    ])('hangs the paths from %s', (_, extra, url) => {
      const [response] = responsesOf({ ...extra, paths: { '/pets': { get: { responses: { 200: { description: 'OK' } } } } } });
      expect(response.request.url).toBe(url);
    });

    it('prefers the server of the operation, and keeps the root of a base path', () => {
      const [root, own] = responsesOf({
        servers: [{ url: '/v1' }],
        paths: { '/': { get: { responses: { 200: {} } } }, '/own': { get: { servers: [{ url: '/other' }], responses: { 200: {} } } } }
      });
      expect([root.request.url, own.request.url]).toEqual(['/v1', '/other/own']);
    });

    it('answers an operation that only has a default response, or none', () => {
      const responses = responsesOf({
        paths: {
          '/default': { get: { responses: { default: { description: 'Anything', content: { 'application/json': { example: { ok: true } } } } } } },
          '/none': { get: {} },
          '/both': { get: { responses: { 201: {}, default: { description: 'Error' } } } }
        }
      });
      expect(responses.map(({ request, response }) => [request.url, response.status])).toEqual([['/default', 200], ['/none', 200], ['/both', 201]]);
      expect(bodyOf(responses[0])).toEqual({ ok: true });
    });

    it('serves a family of statuses as its first code', () => {
      const responses = responsesOf({ paths: { '/x': { get: { responses: { '2XX': {}, '4XX': {} } } } } });
      expect(responses.map(({ response }) => response.status)).toEqual([200, 400]);
    });

    it('sends the declared headers, and a redirect never leaves this server on its own', () => {
      const responses = responsesOf({
        paths: {
          '/old': { get: { responses: { 302: { headers: { 'Location': { schema: { type: 'string', format: 'uri' } }, 'X-Total': { schema: { type: 'integer', example: 7 } }, 'Content-Length': { example: 3 } } } } } },
          '/older': { get: { responses: { 302: { headers: { Location: { example: '/new' } } } } } }
        }
      });
      const headersOf = ({ response }) => Object.fromEntries(response.headers.map(({ name, value }) => [name, value]));
      expect(headersOf(responses[0])).toEqual({ 'Content-Type': 'application/json', 'Location': '/', 'X-Total': '7' });
      expect(headersOf(responses[1]).Location).toBe('/new');
    });
  });

  it('keeps the numbers inside a range that has only one end', () => {
    for (let i = 0; i < 20; i += 1) {
      expect(schemaToExample({ type: 'integer', minimum: 500 })).toBeGreaterThanOrEqual(500);
      expect(schemaToExample({ type: 'integer', maximum: 0 })).toBeLessThanOrEqual(0);
    }
  });
});
