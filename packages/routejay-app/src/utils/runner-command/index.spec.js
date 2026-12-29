import { canRunnerRun, runnerCommandOf } from './index';
import { isWindowsOS } from 'utils/common/platform';

jest.mock('utils/common/platform', () => ({ ...jest.requireActual('utils/common/platform'), isWindowsOS: jest.fn(() => false) }));

const collection = { pathname: '/api/shop' };
const at = (...files) => files.map((file) => ({ pathname: `/api/shop/${file}` }));

describe('runnerCommandOf', () => {
  test('names the files from the folder of the collection, in the order given', () => {
    expect(runnerCommandOf({ collection, items: at('auth/login.bru', 'a.yml') })).toBe('routejay run auth/login.bru a.yml');
  });

  test('quotes what the terminal would read as something else', () => {
    expect(runnerCommandOf({ collection, items: at('Log in.bru', 'it\'s $5.bru', '-x.bru'), environmentName: 'My local' }))
      .toBe(`routejay run 'Log in.bru' 'it'\\''s $5.bru' ./-x.bru --env 'My local'`);
  });

  test('uses double quotes on Windows', () => {
    isWindowsOS.mockReturnValueOnce(true);
    expect(runnerCommandOf({ collection, items: at('Log in.bru') })).toBe('routejay run "Log in.bru"');
  });
});

test('only saved HTTP and GraphQL requests can be run', () => {
  const saved = { type: 'http-request', pathname: '/api/shop/a.bru' };
  expect(canRunnerRun(saved)).toBe(true);
  expect(canRunnerRun({ ...saved, type: 'graphql-request' })).toBe(true);
  expect(canRunnerRun({ ...saved, type: 'grpc-request' })).toBe(false);
  expect(canRunnerRun({ ...saved, isTransient: true })).toBe(false);
});
