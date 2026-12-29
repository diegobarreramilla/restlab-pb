import '@testing-library/jest-dom';
import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import MockServerFact from './index';

const show = (server) => {
  const mockServer = {
    servers: { m1: server },
    instancesByWorkspace: { w1: [{ uid: 'm1', sourceType: 'collection', collectionUid: 'c1' }] }
  };
  const store = configureStore({ reducer: { mockServer: (state = mockServer) => state, workspaces: (state = { activeWorkspaceUid: 'w1', workspaces: [] }) => state } });
  return render(<Provider store={store}><MockServerFact collection={{ uid: 'c1' }} /></Provider>).container;
};

test('names the port only while the server runs', () => {
  expect(show({ status: 'running', port: 4000 })).toHaveTextContent('Port 4000');
  expect(show({ status: 'stopped', port: 4000 })).toBeEmptyDOMElement();
  expect(show({ status: 'error', port: null })).toHaveTextContent('Error');
});
