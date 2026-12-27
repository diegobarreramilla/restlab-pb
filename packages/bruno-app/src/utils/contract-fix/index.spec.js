// The app's Jest setup replaces nanoid with a stub that lacks customAlphabet, which the importer uses for ids.
jest.mock('nanoid', () => {
  let counter = 0;
  const next = () => String(counter++).padStart(21, '0');
  return { nanoid: next, customAlphabet: () => next };
});

import { findCodeDrift, requestWithFix, savedRequestsOf } from 'utils/code-drift';
import { proposeContractFix } from './index';

const orderSchema = {
  type: 'object',
  required: ['email', 'address', 'items'],
  properties: {
    email: { type: 'string', example: 'ana@example.com' },
    note: { type: 'string' },
    address: { type: 'object', required: ['city'], properties: { city: { type: 'string', example: 'Lima' } } },
    items: { type: 'array', items: { type: 'object', required: ['price'], properties: { sku: { type: 'string' }, price: { type: 'number', example: 9.5 } } } }
  }
};

const project = {
  projectPath: '/p',
  spec: {
    openapi: '3.0.0',
    info: { title: 'Shop', version: '1' },
    servers: [{ url: 'http://localhost:3000/api' }],
    paths: {
      '/orders': {
        post: {
          parameters: [
            { name: 'page', in: 'query', required: true, schema: { type: 'integer', example: 2 } },
            { name: 'X-Tenant', in: 'header', required: true, schema: { type: 'string', example: 'acme' } }
          ],
          requestBody: { required: true, content: { 'application/json': { schema: orderSchema } } }
        }
      },
      '/login': {
        post: {
          requestBody: {
            required: true,
            content: { 'application/x-www-form-urlencoded': { schema: { type: 'object', required: ['user', 'scope'], properties: { user: { type: 'string' }, scope: { type: 'string', example: 'read' } } } } }
          }
        }
      }
    }
  }
};

const request = (path, contents) => ({ uid: 'r', name: 'r', type: 'http-request', request: { method: 'POST', url: `{{host}}${path}`, params: [], headers: [], ...contents } });

const contractOf = (item) => findCodeDrift(project, savedRequestsOf([item], { withContents: true })).find(({ kind }) => kind === 'contract');
const fixed = (item) => requestWithFix(item, proposeContractFix(project, contractOf(item)));
const jsonBody = (json) => ({ body: { mode: 'json', json } });
const whole = { params: [{ uid: 'q', name: 'page', value: '1', type: 'query', enabled: true }], headers: [{ uid: 'h', name: 'x-tenant', value: 'mine', enabled: true }] };

describe('proposeContractFix', () => {
  it('adds the parameter, the header and the body with the example values, and only what is not described is left', () => {
    const item = request('/orders?sort=asc#top', { params: [{ uid: 's', name: 'sort', value: 'asc', type: 'query', enabled: true }], body: { mode: 'none' } });
    const after = fixed(item);
    expect(after.url).toBe('{{host}}/orders?sort=asc&page=2#top');
    expect(after.headers).toEqual([expect.objectContaining({ name: 'X-Tenant', value: 'acme', enabled: true })]);
    expect(JSON.parse(after.body.json)).toMatchObject({ email: 'ana@example.com', address: { city: 'Lima' } });
    expect(contractOf({ ...item, request: { ...item.request, ...after } }).changes).toEqual([{ change: 'unknown', in: 'query', name: 'sort' }]);
  });

  it('adds fields inside objects and to each entry of a list, keeping comments, variables and spacing', () => {
    const json = '{\n    // who buys\n    "email": {{email}},\n    "address": {},\n    "items": [\n        { "sku": "{{sku}}" },\n        { "price": 3 }\n    ]\n}';
    const after = fixed(request('/orders?page=1', { ...whole, ...jsonBody(json) }));
    expect(after.body.json).toContain('// who buys\n    "email": {{email}},');
    expect(after.body.json).toContain('"sku": "{{sku}}"');
    const read = JSON.parse(after.body.json.replace('// who buys', '').replace('{{email}}', '"x"'));
    expect(read).toEqual({ email: 'x', address: { city: 'Lima' }, items: [{ sku: '{{sku}}', price: 9.5 }, { price: 3 }] });
    expect(after.url).toBe('{{host}}/orders?page=1');
    expect(after.headers).toEqual(whole.headers);
  });

  it('keeps a body written in one line in one line', () => {
    const after = fixed(request('/orders?page=1', { ...whole, ...jsonBody('{"address":{"city":"Cusco"},"items":[]}') }));
    expect(after.body.json).toBe('{"address":{"city":"Cusco"},"items":[],"email": "ana@example.com"}');
  });

  it('adds the fields of a form', () => {
    const user = { uid: 'f', name: 'user', value: 'ana', enabled: true };
    const after = fixed(request('/login', { body: { mode: 'formUrlEncoded', formUrlEncoded: [user] } }));
    expect(after.body.formUrlEncoded).toEqual([user, expect.objectContaining({ name: 'scope', value: 'read' })]);
  });

  it('starts from the unsaved changes and does not repeat what they already add', () => {
    const item = request('/orders?page=1', { ...whole, ...jsonBody('{"address":{"city":"Cusco"},"items":[]}') });
    const fix = proposeContractFix(project, contractOf(item));
    const draft = { request: { ...item.request, ...jsonBody('{"address":{"city":"Cusco"},"items":[],"email":"mine"}') } };
    expect(requestWithFix({ ...item, draft }, fix)).toEqual({ method: 'POST', url: item.request.url, params: whole.params, headers: whole.headers, body: draft.request.body });
  });

  it('proposes nothing for a difference that is not something missing', () => {
    const item = request('/orders?page=1', { ...whole, ...jsonBody('{"email":1,"address":{"city":"Cusco"},"items":[],"extra":true}') });
    expect(contractOf(item).changes.map(({ change }) => change)).toEqual(['type', 'unknown']);
    expect(proposeContractFix(project, contractOf(item))).toBeNull();
    expect(proposeContractFix(project, { kind: 'missing-route' })).toBeNull();
  });
});
