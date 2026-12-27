import { applyRunnerChoice, readRunnerChoice } from './index';

const request = (uid, file) => ({ uid, pathname: `/shop/${file}` });
const login = request('u1', 'auth/Log in.bru');
const orders = request('u2', 'Orders.bru');
const ping = request('u3', 'Ping.bru');
const never = () => false;

const choose = (requests, selectedUids, { runnerChoice, isDisabled = never } = {}) =>
  readRunnerChoice({ collection: { pathname: '/shop', runnerChoice }, requests, selectedUids, isDisabled });

describe('runner choice', () => {
  it('keeps the order and what was left out, by path', () => {
    expect(choose([ping, login, orders], ['u3', 'u1'])).toEqual({
      order: ['Ping', 'auth/Log in', 'Orders'],
      leftOut: ['Orders']
    });
  });

  it('applies it to other ids, another folder and the other format', () => {
    const runnerChoice = choose([ping, login, orders], ['u3', 'u1']);
    const reopened = ['auth/Log in.yml', 'Orders.yml', 'Ping.yml'].map((file, index) => ({ uid: `n${index}`, pathname: `/moved/${file}` }));
    const { requests, chosenUids } = applyRunnerChoice({ pathname: '/moved', runnerChoice }, reopened);
    expect(requests.map((item) => item.uid)).toEqual(['n2', 'n0', 'n1']);
    expect([...chosenUids]).toEqual(['n0', 'n2']);
  });

  it('puts a new request last, and in the run only when nothing was left out', () => {
    const fresh = request('u4', 'Fresh.bru');
    const all = choose([orders, login], ['u1', 'u2']);
    const applied = applyRunnerChoice({ pathname: '/shop', runnerChoice: all }, [fresh, login, orders]);
    expect(applied.requests).toEqual([orders, login, fresh]);
    expect(applied.chosenUids.has('u4')).toBe(true);

    const some = choose([orders, login], ['u1']);
    expect(applyRunnerChoice({ pathname: '/shop', runnerChoice: some }, [fresh, login, orders]).chosenUids.has('u4')).toBe(false);
  });

  it('does not take a request hidden by a filter as left out, nor forget that it was', () => {
    const isDisabled = (item) => item !== ping;
    const runnerChoice = { order: [], leftOut: ['Orders'] };
    expect(choose([login, orders, ping], ['u3'], { runnerChoice, isDisabled }).leftOut).toEqual(['Orders']);
  });
});
