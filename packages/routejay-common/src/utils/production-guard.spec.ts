import { getGlobalEnvironmentUids, hasProductionGlobal, isProductionEnvironment, mayChangeData } from './production-guard';

const env = (name: string, parent?: string) => ({ uid: `uid-${name}`, name, variables: [], extends: parent });

describe('isProductionEnvironment', () => {
  const marks = { collections: { 'c:/work/shop': ['prod'] }, globals: ['uid-live'] };
  const environments = [env('prod'), env('prod-eu', 'prod'), env('local')];
  const check = (environment: any, folder: string | undefined = 'C:\\Work\\shop\\') => isProductionEnvironment({ marks, folder, environments, environment });

  it('finds the marked environment, whatever the separators and letter case of the folder', () => {
    expect(check(environments[0])).toBe(true);
    expect(check(environments[2])).toBe(false);
  });

  it('counts an environment that inherits from a marked one', () => {
    expect(check(environments[1])).toBe(true);
  });

  it('is false with no environment, for another folder and with no marks', () => {
    expect(check(undefined)).toBe(false);
    expect(check(environments[0], '/other')).toBe(false);
    expect(isProductionEnvironment({ marks: null, folder: '/x', environment: environments[0] })).toBe(false);
  });

  it('follows the inheritance of the active global environment', () => {
    const globalEnvironments = [env('live'), env('live-eu', 'live'), env('dev')];
    const uidsOf = (activeGlobalEnvironmentUid: string | null) => getGlobalEnvironmentUids({ globalEnvironments, activeGlobalEnvironmentUid });
    expect(hasProductionGlobal(marks, uidsOf('uid-live-eu'))).toBe(true);
    expect(hasProductionGlobal(marks, uidsOf('uid-dev'))).toBe(false);
    expect(uidsOf(null)).toEqual([]);
    expect(hasProductionGlobal(marks, undefined)).toBe(false);
  });
});

describe('mayChangeData', () => {
  it('goes by the method', () => {
    ['GET', 'head', 'OPTIONS', undefined].forEach((method) => expect(mayChangeData({ method })).toBe(false));
    ['POST', 'put', 'PATCH', ' delete ', 'PURGE'].forEach((method) => expect(mayChangeData({ method })).toBe(true));
  });

  it('goes by the operation in GraphQL', () => {
    const graphql = (query: unknown) => mayChangeData({ method: 'POST', isGraphql: true, data: { query } });
    expect(graphql('query { orders { id } }')).toBe(false);
    expect(graphql('{ mutation { id } }')).toBe(false);
    expect(graphql('# mutation\nquery Q($a: String = "mutation") { a(b: $a) }')).toBe(false);
    expect(graphql('mutation { pay(id: 1) { ok } }')).toBe(true);
    expect(graphql('{ a } # note\rmutation { pay(id: 1) { ok } }')).toBe(true);
    expect(graphql('fragment F on Order { id } mutation Pay { pay { ...F } }')).toBe(true);
    expect(mayChangeData({ method: 'POST', isGraphql: true, data: JSON.stringify({ query: '{ a }' }) })).toBe(false);
  });

  it('takes a GraphQL body it cannot read for a write', () => {
    expect(mayChangeData({ method: 'POST', isGraphql: true, data: 'not json' })).toBe(true);
    expect(mayChangeData({ method: 'POST', isGraphql: true, data: {} })).toBe(true);
  });
});
