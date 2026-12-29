jest.mock('electron', () => ({ dialog: { showMessageBox: jest.fn() } }));
jest.mock('../../store/production-environments', () => ({ productionEnvironments: jest.fn() }));

const { dialog } = require('electron');
const { createSendPermit } = require('./production-guard');

const environment = { uid: 'e', name: 'prod' };
const marks = { collections: { '/shop': ['prod'] }, globals: ['live'] };
const permitFor = (options) => createSendPermit({
  mainWindow: {},
  collection: { pathname: '/shop', environments: [environment] },
  environment,
  getMarks: () => marks,
  ...options
});
const remove = { method: 'delete', url: 'https://user:pass@api.shop.com/orders/1?key=secret' };
const answer = (response, checkboxChecked = false) => dialog.showMessageBox.mockResolvedValue({ response, checkboxChecked });

describe('createSendPermit', () => {
  beforeEach(() => dialog.showMessageBox.mockReset());

  it('asks before a write, without showing the secrets of the address, and once per send', async () => {
    answer(0);
    const permit = permitFor();
    await Promise.all([permit.allowRequest(remove), permit.allowScriptSend(remove)]);
    await permit.allowRequest(remove);
    expect(dialog.showMessageBox).toHaveBeenCalledTimes(1);
    const { message, detail, cancelId, defaultId } = dialog.showMessageBox.mock.calls[0][1];
    expect(message).toContain('DELETE');
    expect(detail).toContain('https://api.shop.com/orders/1');
    expect(detail).not.toMatch(/secret|pass/);
    expect([cancelId, defaultId]).toEqual([1, 1]);
  });

  it('refuses every write of the send when the user cancels, and asks again on the next', async () => {
    answer(1);
    const permit = permitFor();
    await expect(permit.allowRequest(remove)).rejects.toThrow('Not sent');
    await expect(permit.allowRequest(remove)).rejects.toThrow('Not sent');
    expect(dialog.showMessageBox).toHaveBeenCalledTimes(1);
    await expect(permitFor().allowRequest(remove)).rejects.toThrow('Not sent');
    expect(dialog.showMessageBox).toHaveBeenCalledTimes(2);
  });

  it('does not ask for reads or outside production', async () => {
    await permitFor().allowRequest({ method: 'GET', url: 'https://a.com' });
    await permitFor().allowRequest({ method: 'POST', url: 'https://a.com', isGraphql: true, data: { query: '{ a }' } });
    await permitFor({ environment: { uid: 'x', name: 'local' } }).allowRequest(remove);
    await permitFor({ environment: undefined }).allowWebSocket({ url: 'wss://a.com' });
    expect(dialog.showMessageBox).not.toHaveBeenCalled();
  });

  it('asks for a marked global environment, for gRPC and for a WebSocket', async () => {
    answer(1);
    const globalOnly = { environment: undefined, collection: { pathname: '/other', globalEnvironmentUids: ['live'] } };
    await expect(permitFor(globalOnly).allowRequest(remove)).rejects.toThrow('Not sent');
    await expect(permitFor().allowGrpc({ url: 'http://a.com', method: '/Shop/Pay' })).rejects.toThrow('Not sent');
    await expect(permitFor().allowWebSocket({ url: 'wss://a.com' })).rejects.toThrow('Not sent');
    expect(dialog.showMessageBox).toHaveBeenCalledTimes(3);
  });

  it('never lets the agent write, and does not ask the user for it', async () => {
    await expect(permitFor({ byAgent: true }).allowRequest(remove)).rejects.toThrow('agent');
    await expect(permitFor({ byAgent: true }).allowScriptSend(remove)).rejects.toThrow('agent');
    await permitFor({ byAgent: true }).allowRequest({ method: 'GET', url: 'https://a.com' });
    expect(dialog.showMessageBox).not.toHaveBeenCalled();
  });

  it('remembers a script call the user chose not to be asked about, and only that call', async () => {
    answer(0, true);
    const login = { method: 'POST', url: 'https://api.shop.com/login' };
    await permitFor().allowScriptSend(login);
    await permitFor().allowScriptSend(login);
    expect(dialog.showMessageBox).toHaveBeenCalledTimes(1);
    answer(1);
    await expect(permitFor().allowRequest(login)).rejects.toThrow('Not sent');
    await expect(permitFor().allowScriptSend({ ...login, method: 'DELETE' })).rejects.toThrow('Not sent');
  });
});
