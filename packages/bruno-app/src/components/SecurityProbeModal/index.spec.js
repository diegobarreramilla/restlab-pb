import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import themes from 'themes/index';
import SecurityProbeModal from './index';

jest.mock('nanoid', () => ({ nanoid: () => 'n'.repeat(21), customAlphabet: () => () => 'u'.repeat(21) }));
jest.mock('react-hot-toast', () => ({ error: jest.fn(), success: jest.fn() }));
jest.mock('providers/ReduxStore/slices/collections/actions', () => ({
  saveSecurityProbeRequest: jest.fn((payload) => ({ type: 'test/save', payload }))
}));

const { saveSecurityProbeRequest } = jest.requireMock('providers/ReduxStore/slices/collections/actions');

const item = (method = 'GET') => ({ uid: 'item-1', type: 'http-request', name: 'Get user', request: { method, url: 'http://localhost:3000/users/1', headers: [], params: [], body: { mode: 'none' }, auth: { mode: 'inherit' } } });

const collection = (environments = [{ uid: 'a', name: 'User A', variables: [] }, { uid: 'b', name: 'User B', variables: [] }]) => ({
  uid: 'col-1',
  pathname: '/collections/api',
  activeEnvironmentUid: environments.length ? 'a' : null,
  environments,
  root: { request: { headers: [] } },
  items: []
});

const renderModal = ({ requestItem = item(), requestCollection = collection() } = {}) => render(
  <Provider store={configureStore({ reducer: (state = { globalEnvironments: { globalEnvironments: [], activeGlobalEnvironmentUid: null } }) => state })}>
    <ThemeProvider theme={themes.light}>
      <SecurityProbeModal item={requestItem} collection={requestCollection} onClose={jest.fn()} />
    </ThemeProvider>
  </Provider>
);

describe('SecurityProbeModal', () => {
  beforeEach(() => {
    window.ipcRenderer = { invoke: jest.fn() };
    saveSecurityProbeRequest.mockClear();
  });

  it('reports a server that answers with data without credentials, and saves it as a request', async () => {
    window.ipcRenderer.invoke.mockResolvedValue({ status: 200, statusText: 'OK', size: 120, credentialNames: [] });
    renderModal();

    fireEvent.click(screen.getByTestId('security-probe-send-no-auth'));
    await waitFor(() => expect(screen.getByTestId('security-probe-result-no-auth')).toHaveTextContent('answered 200 OK with 120 bytes without any credential'));
    expect(screen.getByTestId('security-probe-result-no-auth')).toHaveAttribute('data-verdict', 'finding');
    const [channel, params] = window.ipcRenderer.invoke.mock.calls[0];
    expect(channel).toBe('renderer:security-probe:run');
    expect(params).toMatchObject({ mode: 'no-auth', allowDataChange: false });

    fireEvent.click(screen.getByTestId('security-probe-save-no-auth'));
    await waitFor(() => expect(saveSecurityProbeRequest).toHaveBeenCalledWith({ collectionUid: 'col-1', itemUid: 'item-1', mode: 'no-auth', otherEnvironmentUid: undefined, credentialNames: [] }));
  });

  it('probes as the chosen environment and says when the server refuses', async () => {
    window.ipcRenderer.invoke.mockResolvedValue({ status: 403, statusText: 'Forbidden', size: 10, credentialNames: ['token'] });
    renderModal();

    fireEvent.click(screen.getByTestId('security-probe-send-other-environment'));
    await waitFor(() => expect(screen.getByTestId('security-probe-result-other-environment')).toHaveTextContent('Refused with 403 Forbidden'));
    expect(window.ipcRenderer.invoke.mock.calls[0][1]).toMatchObject({ mode: 'other-environment', otherEnvironment: { uid: 'b' }, environment: { uid: 'a' } });
    expect(screen.queryByTestId('security-probe-save-other-environment')).not.toBeInTheDocument();
  });

  it('asks before sending to a host that is not local, and resends once the user declares it', async () => {
    window.ipcRenderer.invoke
      .mockResolvedValueOnce({ error: 'host-not-declared', host: 'api.example.com' })
      .mockResolvedValueOnce(['api.example.com'])
      .mockResolvedValueOnce({ status: 401, statusText: 'Unauthorized', size: 0 });
    renderModal();

    fireEvent.click(screen.getByTestId('security-probe-send-no-auth'));
    await waitFor(() => expect(screen.getByTestId('security-probe-result-no-auth')).toHaveTextContent('api.example.com is not on this computer'));
    fireEvent.click(screen.getByTestId('security-probe-declare-no-auth'));
    await waitFor(() => expect(screen.getByTestId('security-probe-result-no-auth')).toHaveTextContent('Refused with 401'));
    expect(window.ipcRenderer.invoke.mock.calls[1]).toEqual(['renderer:security-probe:declare-host', { collectionPath: '/collections/api', host: 'api.example.com' }]);
  });

  it('sends a data-changing request only after its own confirmation', async () => {
    window.ipcRenderer.invoke.mockResolvedValue({ status: 401, size: 0 });
    renderModal({ requestItem: item('DELETE') });

    expect(screen.getByTestId('security-probe-send-no-auth')).toBeDisabled();
    fireEvent.click(screen.getByTestId('security-probe-allow-data-change'));
    fireEvent.click(screen.getByTestId('security-probe-send-no-auth'));
    await waitFor(() => expect(window.ipcRenderer.invoke.mock.calls[0][1]).toMatchObject({ allowDataChange: true }));
  });

  it('explains what is missing to probe as another environment', () => {
    renderModal({ requestCollection: collection([{ uid: 'a', name: 'User A', variables: [] }]) });
    expect(screen.getByText(/Create a second environment/)).toBeInTheDocument();
    expect(screen.getByTestId('security-probe-send-other-environment')).toBeDisabled();
  });

  it('saves a finding once: the link waits while it saves and then says it is saved', async () => {
    window.ipcRenderer.invoke.mockResolvedValue({ status: 200, statusText: 'OK', size: 5, credentialNames: [] });
    let finishSave;
    saveSecurityProbeRequest.mockImplementationOnce(() => () => new Promise((resolve) => {
      finishSave = resolve;
    }));
    renderModal();

    fireEvent.click(screen.getByTestId('security-probe-send-no-auth'));
    await waitFor(() => expect(screen.getByTestId('security-probe-save-no-auth')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('security-probe-save-no-auth'));
    expect(screen.getByTestId('security-probe-save-no-auth')).toBeDisabled();
    fireEvent.click(screen.getByTestId('security-probe-save-no-auth'));
    expect(saveSecurityProbeRequest).toHaveBeenCalledTimes(1);

    finishSave();
    await waitFor(() => expect(screen.getByTestId('security-probe-saved-no-auth')).toBeInTheDocument());
    expect(screen.queryByTestId('security-probe-save-no-auth')).not.toBeInTheDocument();
  });

  it('probes as an environment that still exists and is not the active one', async () => {
    window.ipcRenderer.invoke.mockResolvedValue({ status: 403, size: 0 });
    const environments = [{ uid: 'a', name: 'User A', variables: [] }, { uid: 'b', name: 'User B', variables: [] }, { uid: 'c', name: 'User C', variables: [] }];
    const { rerender } = renderModal({ requestCollection: collection(environments) });
    fireEvent.change(screen.getByTestId('security-probe-environment'), { target: { value: 'c' } });

    rerender(
      <Provider store={configureStore({ reducer: (state = { globalEnvironments: { globalEnvironments: [], activeGlobalEnvironmentUid: null } }) => state })}>
        <ThemeProvider theme={themes.light}>
          <SecurityProbeModal item={item()} collection={collection(environments.filter((environment) => environment.uid !== 'c'))} onClose={jest.fn()} />
        </ThemeProvider>
      </Provider>
    );
    expect(screen.getByTestId('security-probe-environment')).toHaveValue('b');
    fireEvent.click(screen.getByTestId('security-probe-send-other-environment'));
    await waitFor(() => expect(window.ipcRenderer.invoke.mock.calls[0][1]).toMatchObject({ otherEnvironment: { uid: 'b' } }));
  });
});
