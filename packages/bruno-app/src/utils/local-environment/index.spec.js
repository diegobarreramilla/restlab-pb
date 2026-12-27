import { addressFor, proposeLocalEnvironment } from './index';

let mockNextId = 0;
jest.mock('nanoid', () => ({ nanoid: () => `n${mockNextId++}`, customAlphabet: () => () => `u${mockNextId++}` }));

const servers = [{ url: 'http://localhost:4100', location: 'src/app.js:3' }];
const project = { projectPath: '/code/shop', localSetup: { servers, variables: [{ name: 'STORE_ID', value: '7', location: '.env.example:2' }, { name: 'API_KEY', value: 'changeme', location: '.env.example:3' }] } };
const request = (uid, url, more) => ({ uid, name: uid, type: 'http-request', request: { method: 'GET', url, headers: [], params: [], ...more } });
const propose = (collection, globals) => proposeLocalEnvironment(project, { uid: 'c', environments: [], ...collection }, globals);

describe('proposeLocalEnvironment', () => {
  it('asks for the address and for the variables nothing defines, the address first', () => {
    const { name, variables } = propose({
      items: [request('a', '{{baseUrl}}/stores/{{storeId}}', { headers: [{ name: 'x', value: '{{apiKey}}', enabled: true }] })]
    });
    expect(name).toBe('Local');
    expect(variables[0]).toMatchObject({ name: 'baseUrl', address: 'full', secret: false });
    expect(variables).toContainEqual({ name: 'storeId', address: null, secret: false, value: '7', location: '.env.example:2' });
    // The example of a credential is not one
    expect(variables).toContainEqual({ name: 'apiKey', address: null, secret: true, value: '', location: '.env.example:3' });
  });

  it('knows a variable that only holds the host', () => {
    expect(propose({ items: [request('a', 'http://{{host}}/x')] }).variables).toMatchObject([{ name: 'host', address: 'host' }]);
  });

  it('leaves out what an answer, a folder or a global environment gives', () => {
    const items = [
      request('login', '{{baseUrl}}/login', { vars: { res: [{ name: 'token', value: 'res.body.token', enabled: true }] } }),
      { uid: 'f', type: 'folder', name: 'f', root: { request: { vars: { req: [{ name: 'page', value: '1' }] } } }, items: [request('b', '{{baseUrl}}/{{token}}/{{page}}/{{region}}')] }
    ];
    expect(propose({ items }, { region: 'eu' }).variables.map(({ name }) => name)).toEqual(['baseUrl']);
  });

  it('proposes the usual variable for a collection without requests', () => {
    expect(propose({ items: [] }).variables).toMatchObject([{ name: 'baseUrl', address: 'full' }]);
  });

  it('proposes nothing when an environment already has the address', () => {
    const environments = [{ name: 'Dev', variables: [{ name: 'baseUrl', value: '' }] }];
    expect(propose({ environments, items: [request('a', '{{baseUrl}}/{{other}}')] })).toBeNull();
    expect(propose({ environments, items: [] })).toBeNull();
  });

  it('proposes nothing when the requests need no variable', () => {
    expect(propose({ items: [request('a', 'http://localhost:4100/x')] })).toBeNull();
  });

  it('does not take the name of another environment', () => {
    expect(propose({ environments: [{ name: 'local', variables: [] }], items: [] }).name).toBe('Local 2');
  });
});

describe('addressFor', () => {
  it('gives each variable the part it holds', () => {
    expect(addressFor('full', ' http://localhost:3000/ ')).toBe('http://localhost:3000');
    expect(addressFor('host', 'http://localhost:3000')).toBe('localhost:3000');
  });
});
