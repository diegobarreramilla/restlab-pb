import chai from 'chai';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { CHECK_END, CHECK_START, checkCode, describeCheck, hasCheck, withCheck } from './index';

const answer = (data, { status = 200, type = 'application/json; charset=utf-8' } = {}) => ({ status, headers: { 'content-type': type }, data });

// What the app does with a request's Tests, reduced to what this code uses.
const run = (code, { status, headers, data }) => {
  const ajv = new Ajv({ allErrors: true });
  addFormats(ajv);
  chai.use(({ Assertion }) => Assertion.addMethod('jsonSchema', function (schema) {
    this.assert(ajv.validate(schema, this._obj), ajv.errorsText(), 'matches');
  }));
  const results = [];
  const test = (name, check) => {
    try {
      check();
      results.push('pass');
    } catch (error) {
      results.push(error.message);
    }
  };

  new Function('test', 'expect', 'res', code)(test, chai.expect, { getStatus: () => status, getBody: () => data, getHeader: (name) => headers[name] });
  return results;
};

const reasons = (check) => Object.fromEntries(check.loose.map(({ path, reason }) => [path, reason]));

describe('describeCheck', () => {
  const user = { id: 7, name: 'Ada', active: true, manager: null, address: { city: 'Lima' } };

  it('passes with the same answer and fails when a field disappears, changes or the status is another', () => {
    const code = checkCode(describeCheck({ answers: [answer(user), answer(user)] }), 'Right');

    expect(run(code, answer(user))).toEqual(['pass']);
    expect(run(code, answer({ ...user, extra: 1 }))).toEqual(['pass']);
    const { name, ...withoutName } = user;
    expect(run(code, answer(withoutName))[0]).toMatch(/name/);
    expect(run(code, answer({ ...user, address: {} }))[0]).toMatch(/city/);
    expect(run(code, answer({ ...user, name: 'Grace' }))).not.toEqual(['pass']);
    expect(run(code, answer(user, { status: 500 }))).not.toEqual(['pass']);
    expect(run(code, answer(user, { type: 'text/html' }))).not.toEqual(['pass']);
  });

  it('checks only the type of what two answers do not share', () => {
    const check = describeCheck({ answers: [answer({ id: 7, visits: 1, note: null }), answer({ id: 7, visits: 2, note: 'x', once: 1 })] });
    const code = checkCode(check, 'Right');

    expect(reasons(check)).toEqual({ visits: 'changes', note: 'changes', once: 'optional' });
    expect(run(code, answer({ id: 7, visits: 9, note: null }))).toEqual(['pass']);
    expect(run(code, answer({ id: 7, visits: 'many', note: null }))).not.toEqual(['pass']);
    expect(run(code, answer({ id: 7, note: null }))).not.toEqual(['pass']);
  });

  it('knows by its form what changes every time, when the request was not sent twice', () => {
    const created = {
      id: 41,
      userId: 3,
      uuid: '0b7f2c1e-8d5f-4a7e-9a51-3f1f6f3b2a10',
      createdAt: '2026-12-25T10:00:00Z',
      day: '2026-12-25',
      expires: 1798200000,
      requestHash: 'a81bc81bdead4e5dabff90865d1e13b1',
      total: 12.5
    };
    const check = describeCheck({ answers: [answer(created, { status: 201 })] });

    expect(reasons(check)).toEqual({ id: 'identifier', userId: 'identifier', uuid: 'identifier', createdAt: 'date', day: 'date', expires: 'date', requestHash: 'identifier' });
    expect(run(checkCode(check, 'Right'), answer({ ...created, id: 42, createdAt: '2027-01-01T00:00:00.5+02:00' }, { status: 201 }))).toEqual(['pass']);
    expect(run(checkCode(check, 'Right'), answer({ ...created, createdAt: 'yesterday' }, { status: 201 }))).not.toEqual(['pass']);
  });

  it('describes the items of a list by their fields, never by their values', () => {
    const list = [{ id: 1, name: 'Ada', tags: ['a'] }, { id: 2, name: null, tags: [] }];
    const check = describeCheck({ answers: [answer(list), answer(list)] });
    const code = checkCode(check, 'Right');

    expect(check.values).toEqual([]);
    expect(code).not.toContain('Ada');
    expect(run(code, answer([]))).toEqual(['pass']);
    expect(run(code, answer([{ id: 9, name: 'Eva', tags: ['z'] }]))).toEqual(['pass']);
    expect(run(code, answer([{ id: 9, tags: [] }]))).not.toEqual(['pass']);
  });

  it('never writes what looks secret, and writes an e-mail address only when asked', () => {
    const data = { accessToken: 'abc', echo: 's3cret', email: 'ada@example.com', plan: 'free' };
    const secretValues = new Set(['s3cret']);
    const answers = [answer(data), answer(data)];
    const code = checkCode(describeCheck({ answers, secretValues }), 'Right');

    ['abc', 's3cret', 'ada@example.com'].forEach((value) => expect(code).not.toContain(value));
    expect(code).toContain('plan: { const: "free" }');
    expect(checkCode(describeCheck({ answers, secretValues, choices: { email: true, plan: false } }), 'Right')).toMatch(/const: "ada@example.com"[^]*plan: \{ type: "string" \}/);
    const shapeOnly = checkCode(describeCheck({ answers, secretValues, withValues: false }), 'Right');
    expect(shapeOnly).not.toContain('const:');
  });

  it('keeps what the server sends as data, whatever it holds', () => {
    const data = { 'a-b': '"); process.exit(); ("', 'quote"d': 'line\nbreak\u2028', 'constructor': 1, 'template': '{{secret}}' };
    const parsed = JSON.parse(`{"__proto__":{"x":1},${JSON.stringify(data).slice(1)}`);
    const code = checkCode(describeCheck({ answers: [answer(parsed), answer(parsed)] }), 'Right');

    expect(run(code, answer(parsed))).toEqual(['pass']);
    expect(code).not.toContain('{{');
    expect(code).not.toContain('__proto__');
  });

  it('handles answers that are not JSON objects', () => {
    expect(run(checkCode(describeCheck({ answers: [answer('pong', { type: 'text/plain' })] }), 'Right'), answer('pong', { type: 'text/plain' }))).toEqual(['pass']);
    expect(checkCode(describeCheck({ answers: [{ status: 204, headers: {}, data: '' }] }), 'Right')).not.toMatch(/getBody|getHeader/);
    expect(run(checkCode(describeCheck({ answers: [answer(null)] }), 'Right'), answer(null))).toEqual(['pass']);
  });

  it('describes a very large answer to the depth that fits', () => {
    const wide = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`group${i}`, Object.fromEntries(Array.from({ length: 30 }, (_, j) => [`field${j}`, j]))]));
    const check = describeCheck({ answers: [answer(wide), answer(wide)] });

    expect(check.isCut).toBe(true);
    expect(run(checkCode(check, 'Right'), answer(wide))).toEqual(['pass']);
    expect(run(checkCode(check, 'Right'), answer({ ...wide, group3: undefined }))).not.toEqual(['pass']);
  });
});

describe('withCheck', () => {
  it('goes after the tests of the user, and later takes the place of the earlier check', () => {
    const mine = 'test("mine", function () {});';
    const once = withCheck(mine, `${CHECK_START}\none\n${CHECK_END}`);
    const twice = withCheck(`${once}\n\ntest("last", function () {});`, `${CHECK_START}\ntwo $&\n${CHECK_END}`);

    expect(hasCheck(mine)).toBe(false);
    expect(hasCheck(once)).toBe(true);
    expect(twice).toBe(`${mine}\n\n${CHECK_START}\ntwo $&\n${CHECK_END}\n\ntest("last", function () {});`);
    expect(withCheck(undefined, 'x')).toBe('x');
  });
});
