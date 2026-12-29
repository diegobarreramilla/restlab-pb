import { formatIpcError, isIpcErrorOfKind } from './error';

// What ipcRenderer.invoke rejects with when the main process throws an error named AlreadyExistsError
const alreadyExists = new Error('Error invoking remote method \'renderer:create-api-spec\': AlreadyExistsError: ruta: /tmp/a.yaml ya existe');

describe('errors from the main process', () => {
  it('shows only the message, whatever the error is named', () => {
    expect(formatIpcError(alreadyExists)).toBe('ruta: /tmp/a.yaml ya existe');
    expect(formatIpcError(new Error('Error invoking remote method \'x\': Error: boom'))).toBe('boom');
  });

  it('tells the kind from the name, not from the translated text', () => {
    expect(isIpcErrorOfKind(alreadyExists, 'AlreadyExists')).toBe(true);
    expect(isIpcErrorOfKind(new Error('path: /tmp/a.yaml already exists'), 'AlreadyExists')).toBe(false);
    expect(isIpcErrorOfKind(undefined, 'AlreadyExists')).toBe(false);
  });
});
