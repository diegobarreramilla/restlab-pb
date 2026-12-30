import { describe, it, expect, jest } from '@jest/globals';
import openApiToRoutejay from '../../src/openapi/openapi-to-routejay';
import { withOnlyPaths } from '../../src/project-routes/used-components';

jest.mock('nanoid', () => {
  let counter = 0;
  const next = () => String(counter++).padStart(21, '0');
  return { nanoid: next, customAlphabet: () => next };
});

const refTo = (name) => ({ $ref: `#/components/schemas/${name}` });
const body = (schema) => ({ requestBody: { content: { 'application/json': { schema } } } });
const object = (properties) => ({ type: 'object', properties });

const describeApi = (schemas, extra = {}) => ({
  openapi: '3.0.0',
  info: { title: 'Shop', version: '1' },
  paths: {},
  components: { schemas, ...extra }
});

const bodyOf = (spec) => JSON.parse(openApiToRoutejay(spec).items[0].request.body.json);

describe('withOnlyPaths', () => {
  it('keeps what the operation reaches through other shared parts, in the order of the description', () => {
    const spec = describeApi({
      Address: object({ city: { type: 'string' } }),
      Unrelated: object({ order: refTo('Order') }),
      Order: object({ customer: refTo('Customer') }),
      Customer: object({ address: refTo('Address') })
    }, {
      requestBodies: {
        NewOrder: { content: { 'application/json': { schema: refTo('Order') } } },
        Other: { content: { 'application/json': { schema: refTo('Unrelated') } } }
      },
      securitySchemes: { token: { type: 'http', scheme: 'bearer' } }
    });
    const paths = { '/orders': { post: { requestBody: { $ref: '#/components/requestBodies/NewOrder' } } } };

    const trimmed = withOnlyPaths(spec, paths);

    expect(Object.keys(trimmed.components.schemas)).toEqual(['Address', 'Order', 'Customer']);
    expect(Object.keys(trimmed.components.requestBodies)).toEqual(['NewOrder']);
    expect(trimmed.components.securitySchemes).toBe(spec.components.securitySchemes);
    expect(trimmed.paths).toBe(paths);
    expect(bodyOf(trimmed)).toEqual(bodyOf({ ...spec, paths }));
    expect(Object.keys(spec.components.schemas)).toHaveLength(4);
  });

  it('stops at schemas that contain each other', () => {
    const spec = describeApi({
      Node: object({ parent: refTo('Tree') }),
      Tree: object({ root: refTo('Node') }),
      Unrelated: object({})
    });

    expect(Object.keys(withOnlyPaths(spec, { '/trees': { post: body(refTo('Tree')) } }).components.schemas)).toEqual(['Node', 'Tree']);
  });

  it('keeps the schemas a discriminator names and the other names of a schema', () => {
    const spec = describeApi({
      Pet: { oneOf: [refTo('Cat')], discriminator: { propertyName: 'kind', mapping: { feline: '#/components/schemas/Feline' } } },
      Cat: object({ kind: { type: 'string' } }),
      Feline: refTo('Cat'),
      Dog: object({})
    });
    const paths = { '/pets': { post: body(refTo('Pet')) } };

    const trimmed = withOnlyPaths(spec, paths);

    expect(Object.keys(trimmed.components.schemas)).toEqual(['Pet', 'Cat', 'Feline']);
    expect(bodyOf(trimmed)).toEqual(bodyOf({ ...spec, paths }));
  });

  it('reads the shared parts of a Swagger 2 description from its root', () => {
    const spec = {
      swagger: '2.0',
      info: { title: 'Shop', version: '1' },
      paths: {},
      parameters: { Page: { name: 'page', in: 'query', type: 'integer' }, Limit: { name: 'limit', in: 'query', type: 'integer' } },
      definitions: { User: object({ name: { type: 'string' } }), Unrelated: object({}) }
    };
    const parameters = [{ $ref: '#/parameters/Page' }, { name: 'body', in: 'body', schema: { $ref: '#/definitions/User' } }];

    const trimmed = withOnlyPaths(spec, { '/users': { post: { parameters } } });

    expect(Object.keys(trimmed.definitions)).toEqual(['User']);
    expect(Object.keys(trimmed.parameters)).toEqual(['Page']);
  });

  it('takes a description without shared parts', () => {
    const paths = { '/health': { get: {} } };

    expect(withOnlyPaths({ openapi: '3.0.0', paths: {} }, paths)).toEqual({ openapi: '3.0.0', paths });
  });
});
