const fs = require('fs');
const os = require('os');
const path = require('path');
const { saveMockResponse, saveMockServer } = require('../src/app/mock-server/mock-server-store');
const { buildRouteMap } = require('@routejay/io');
const { countsOf, readMockResponses } = require('../src/app/mock-server/mock-response-routes');

describe('mock-response-routes', () => {
  let workspacePath;

  beforeEach(() => {
    workspacePath = fs.mkdtempSync(path.join(os.tmpdir(), 'routejay-mock-routes-'));
  });

  afterEach(() => {
    fs.rmSync(workspacePath, { recursive: true, force: true });
  });

  it('has no responses for a missing mock server', () => {
    expect(readMockResponses({ mockServerUid: 'missing-server-uid', workspacePath })).toEqual([]);
  });

  it('propagates parse failures instead of treating them as an empty server', () => {
    const mocksDir = path.join(workspacePath, 'mocks');
    fs.mkdirSync(mocksDir, { recursive: true });
    const pathname = path.join(mocksDir, 'broken.yml');
    fs.writeFileSync(pathname, '- not\n- a mock server\n', 'utf8');

    const { getMockServerUid } = require('../src/app/mock-server/mock-server-store');

    expect(() => readMockResponses({
      mockServerUid: getMockServerUid(pathname),
      workspacePath
    })).toThrow('Invalid mock server file');
  });

  it('groups the stored responses by route', () => {
    const instance = saveMockServer(workspacePath, {
      name: 'Route Table Mock',
      port: 4001,
      sourceType: 'manual',
      globalDelay: 0
    });
    const location = {
      mockServerUid: instance.uid,
      workspacePath
    };

    saveMockResponse(location, {
      uid: 'response-1',
      name: 'List products',
      request: { url: '{{baseUrl}}/products', method: 'GET' },
      response: { status: 200, body: { type: 'json', content: '[]' } },
      rules: { operator: 'AND', conditions: [] }
    });

    saveMockResponse(location, {
      uid: 'response-2',
      name: 'Unauthorized login',
      request: { url: '/auth/login', method: 'POST' },
      response: { status: 401, body: { type: 'json', content: '{}' } },
      rules: { operator: 'AND', conditions: [{ target: 'header', key: 'Authorization', operator: 'equals', value: 'missing' }] }
    });

    saveMockResponse(location, {
      uid: 'response-3',
      name: 'Login success',
      request: { url: '/auth/login', method: 'POST' },
      response: { status: 200, body: { type: 'json', content: '{}' } },
      rules: { operator: 'AND', conditions: [] }
    });

    const routeMap = buildRouteMap(readMockResponses(location));

    expect(countsOf(routeMap)).toEqual({ routeCount: 2, exampleCount: 3 });
    expect(Array.from(routeMap, ([route, responses]) => [route, responses.map(({ responseUid }) => responseUid)])).toEqual([
      ['GET /products', ['response-1']],
      ['POST /auth/login', ['response-2', 'response-3']]
    ]);
  });
});
