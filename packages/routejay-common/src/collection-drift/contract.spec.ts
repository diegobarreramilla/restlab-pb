import { describe, expect, it } from '@jest/globals';
import { findDescriptionDrift } from './index';

const operation = (extra: any) => ({ openapi: '3.0.3', paths: { '/orders': { post: extra } }, components: {
  schemas: {
    Address: { type: 'object', required: ['city'], properties: { city: { type: 'string' }, zip: { type: 'string', nullable: true } } },
    Base: { type: 'object', required: ['id'], properties: { id: { type: 'integer', readOnly: true }, note: { type: 'string' } } },
    Order: {
      allOf: [
        { $ref: '#/components/schemas/Base' },
        {
          type: 'object',
          required: ['email', 'items'],
          properties: {
            email: { type: 'string' },
            total: { type: 'number' },
            address: { $ref: '#/components/schemas/Address' },
            items: { type: 'array', items: { type: 'object', required: ['sku'], properties: { sku: { type: 'string' }, qty: { type: 'integer' } } } }
          }
        }
      ]
    },
    Node: { type: 'object', properties: { child: { $ref: '#/components/schemas/Node' } } }
  },
  securitySchemes: { key: { type: 'apiKey', in: 'query', name: 'api_key' } }
} });

const jsonBody = (schema: any, required = true) => ({ requestBody: { required, content: { 'application/json': { schema } } } });
const order = jsonBody({ $ref: '#/components/schemas/Order' });

const changesOf = (spec: any, request: any, { folder, root }: { folder?: any; root?: any } = {}) => {
  const item = { uid: 'r', name: 'create', type: 'http-request', request: { method: 'POST', url: '{{host}}/orders', ...request } };
  const items = folder ? [{ type: 'folder', name: 'Shop', root: { request: folder }, items: [item] }] : [item];
  return findDescriptionDrift(spec, items, root && { request: root }).flatMap((finding) => finding.changes || []);
};

const json = (text: string) => ({ body: { mode: 'json', json: text } });

describe('what a request sends against its description', () => {
  it('says nothing when they agree, variables and comments included', () => {
    const text = `{
      // the buyer
      "email": "{{email}}", "total": {{total}}, "note": "see http://a.b/*c*/",
      "address": { "city": "Lima", "zip": null },
      "items": [{ "sku": "a", "qty": 1 }, {{more}}]
    }`;
    expect(changesOf(operation(order), json(text))).toEqual([]);
  });

  it('finds missing, unknown and mistyped fields, inside objects and lists, once each', () => {
    const text = '{"email": 5, "nick": "x", "address": {}, "items": [{"sku":"a","qty":"1"},{"qty":"2"}], "total": 3}';
    expect(changesOf(operation(order), json(text))).toEqual([
      { change: 'type', in: 'body', name: 'email', expected: 'string', actual: 'integer' },
      { change: 'unknown', in: 'body', name: 'nick' },
      { change: 'missing', in: 'body', name: 'address.city' },
      { change: 'type', in: 'body', name: 'items[].qty', expected: 'integer', actual: 'string' },
      { change: 'missing', in: 'body', name: 'items[].sku' }
    ]);
  });

  it('never gives a value away', () => {
    expect(JSON.stringify(changesOf(operation(order), json('{"email": 987654, "items": "s3cret"}')))).not.toMatch(/987654|s3cret/);
  });

  it('stays silent when it cannot tell', () => {
    const either = jsonBody({ oneOf: [{ $ref: '#/components/schemas/Order' }, { $ref: '#/components/schemas/Address' }] });
    expect(changesOf(operation(either), json('{"a":1}'))).toEqual([]);
    expect(changesOf(operation(jsonBody({ $ref: 'other.yml#/Order' })), json('{"a":1}'))).toEqual([]);
    expect(changesOf(operation(jsonBody({ type: 'object' })), json('{"a":1}'))).toEqual([]);
    expect(changesOf(operation(jsonBody({ type: 'object', properties: { b: {} }, additionalProperties: true })), json('{"a":1}'))).toEqual([]);
    expect(changesOf(operation(order), json('{ broken'))).toEqual([]);
    expect(changesOf(operation(order), json('{"{{field}}": 1}'))).toEqual([]);
    expect(changesOf(operation(order), { ...json('{}'), script: { req: 'req.setBody({})' } })).toEqual([]);
  });

  it('survives a schema that contains itself and names like those of every object', () => {
    expect(changesOf(operation(jsonBody({ $ref: '#/components/schemas/Node' })), json('{"child":{"child":{"other":1}}}'))).toEqual([{ change: 'unknown', in: 'body', name: 'child.child.other' }]);
    expect(changesOf(operation(jsonBody({ $ref: '#/components/schemas/Node' })), json('{"constructor":1}'))).toEqual([{ change: 'unknown', in: 'body', name: 'constructor' }]);
    const circular = operation(jsonBody({ $ref: '#/components/schemas/A' }));
    (circular.components.schemas as any).A = { $ref: '#/components/schemas/A' };
    expect(changesOf(circular, json('{"a":1}'))).toEqual([]);
  });

  it('reads the types of OpenAPI 3.1', () => {
    const spec = operation(jsonBody({ type: 'object', properties: { a: { type: ['string', 'null'] }, b: { anyOf: [{ type: 'integer' }, { type: 'null' }] } } }));
    expect(changesOf(spec, json('{"a":null,"b":null}'))).toEqual([]);
    expect(changesOf(spec, json('{"a":1,"b":true}'))).toEqual([
      { change: 'type', in: 'body', name: 'a', expected: 'string', actual: 'integer' },
      { change: 'type', in: 'body', name: 'b', expected: 'integer', actual: 'boolean' }
    ]);
  });

  it('compares the format of the body and asks for one that is required', () => {
    expect(changesOf(operation(order), {})).toEqual([{ change: 'missing', in: 'body', name: '' }]);
    expect(changesOf(operation(order), { body: { mode: 'formUrlEncoded', formUrlEncoded: [] } })).toEqual([
      { change: 'body-type', in: 'body', name: '', expected: 'application/json', actual: 'application/x-www-form-urlencoded' }
    ]);
    expect(changesOf(operation(jsonBody({}, false)), {})).toEqual([]);
  });

  it('compares the fields of a form', () => {
    const spec = operation({ requestBody: { content: { 'multipart/form-data': { schema: { type: 'object', required: ['file'], properties: { file: {}, tags: {} } } } } } });
    const form = (names: string[]) => ({ body: { mode: 'multipartForm', multipartForm: names.map((name) => ({ name, enabled: true })) } });
    expect(changesOf(spec, form(['file', 'tags[]']))).toEqual([]);
    expect(changesOf(spec, form(['photo']))).toEqual([{ change: 'missing', in: 'body', name: 'file' }, { change: 'unknown', in: 'body', name: 'photo' }]);
  });

  describe('query and headers', () => {
    const spec = operation({
      parameters: [
        { name: 'page', in: 'query', required: true, schema: { type: 'integer' } },
        { name: 'ids[]', in: 'query', schema: { type: 'array' } },
        { name: 'X-Tenant', in: 'header', required: true },
        { name: 'Authorization', in: 'header', required: true }
      ]
    });

    it('finds what is missing and what the description does not have', () => {
      expect(changesOf(spec, { url: '{{host}}/orders?limit=3&api_key=1&ids[]=2' })).toEqual([
        { change: 'missing', in: 'query', name: 'page' },
        { change: 'unknown', in: 'query', name: 'limit' },
        { change: 'missing', in: 'header', name: 'X-Tenant' }
      ]);
    });

    it('counts what folders, the collection, the authentication and scripts add', () => {
      const url = '{{host}}/orders?page=1';
      const header = { headers: [{ name: 'x-tenant', enabled: true }] };
      expect(changesOf(spec, { url }, { folder: header })).toEqual([]);
      expect(changesOf(spec, { url }, { root: header })).toEqual([]);
      expect(changesOf(spec, { url, auth: { mode: 'apikey', apikey: { key: 'X-Tenant' } } })).toEqual([]);
      expect(changesOf(spec, { url }, { root: { script: { req: 'req.setHeader("X-Tenant", id)' } } })).toEqual([]);
      expect(changesOf(spec, { url, headers: [{ name: 'X-Tenant', enabled: false }] })).toHaveLength(1);
    });
  });

  it('reads Swagger 2', () => {
    const swagger = {
      swagger: '2.0',
      basePath: '/v1',
      definitions: { Order: { type: 'object', required: ['email'], properties: { email: { type: 'string' } } } },
      paths: { '/orders': { post: { parameters: [{ in: 'body', name: 'order', required: true, schema: { $ref: '#/definitions/Order' } }] } } }
    };
    expect(changesOf(swagger, { url: 'http://localhost:1/v1/orders', ...json('{"mail":"x"}') })).toEqual([
      { change: 'missing', in: 'body', name: 'email' },
      { change: 'unknown', in: 'body', name: 'mail' }
    ]);
  });

  it('says nothing of the contents when the description was written from source code', () => {
    expect(changesOf({ ...operation({}), 'x-routejay-generated': true }, { url: '{{host}}/orders?x=1' })).toEqual([]);
  });
});
