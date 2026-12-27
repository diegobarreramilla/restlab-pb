import React from 'react';
import toast from 'react-hot-toast';
import { act, renderHook } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import useConnectProject, { containerFor } from './index';

jest.mock('react-hot-toast', () => Object.assign(jest.fn(), { error: jest.fn() }));
jest.mock('providers/ReduxStore/slices/collections/actions', () => ({ browseDirectory: jest.fn(() => () => Promise.resolve('/code/shop')) }));
jest.mock('hooks/useProjectRoutes', () => ({
  inspectProject: jest.fn(),
  linkProject: jest.fn(() => Promise.resolve({})),
  describeProjectRead: jest.fn(() => 'Found 2 routes')
}));
jest.mock('hooks/useServerLogSource', () => ({
  __esModule: true,
  default: jest.fn(() => null),
  listDockerContainers: jest.fn(),
  setServerLogSource: jest.fn(() => Promise.resolve())
}));

const { browseDirectory } = jest.requireMock('providers/ReduxStore/slices/collections/actions');
const { inspectProject, linkProject } = jest.requireMock('hooks/useProjectRoutes');
const { default: useServerLogSource, listDockerContainers, setServerLogSource } = jest.requireMock('hooks/useServerLogSource');

const servers = [{ url: 'http://localhost:4100' }];
const containers = [{ name: 'db', ports: [5432] }, { name: 'api-1', ports: [4100] }];

const renderConnect = () => {
  const store = configureStore({ reducer: () => ({}) });
  return renderHook(() => useConnectProject({ pathname: '/collections/shop' }), { wrapper: ({ children }) => <Provider store={store}>{children}</Provider> }).result;
};

describe('useConnectProject', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useServerLogSource.mockReturnValue(null);
    inspectProject.mockResolvedValue({ projectPath: '/code/shop', servers, parts: [] });
    listDockerContainers.mockResolvedValue({ containers });
  });

  it('links at once when there is nothing to decide', async () => {
    listDockerContainers.mockResolvedValue({ containers: [], error: 'docker-not-found' });
    const result = renderConnect();
    await act(() => result.current.chooseFolder());
    expect(linkProject).toHaveBeenCalledWith('/collections/shop', '/code/shop');
    expect(result.current.choices).toBeNull();
    expect(setServerLogSource).not.toHaveBeenCalled();
  });

  it('proposes the container of the project, and links nothing until it is confirmed', async () => {
    const result = renderConnect();
    await act(() => result.current.chooseFolder());
    expect(linkProject).not.toHaveBeenCalled();
    expect(result.current.choices[0].container).toEqual({ name: 'api-1', url: 'http://localhost:4100' });

    await act(() => result.current.connect(result.current.choices[0]));
    expect(linkProject).toHaveBeenCalledWith('/collections/shop', '/code/shop');
    expect(setServerLogSource).toHaveBeenCalledWith('/collections/shop', { type: 'docker', container: 'api-1', requestIdHeader: false });
    expect(result.current.choices).toBeNull();
  });

  it('gives each backend its own container', async () => {
    inspectProject.mockResolvedValue({
      projectPath: '/code/shop', servers: [], parts: [
        { projectPath: '/code/shop/api', folder: 'api', servers, frameworks: ['Express'], routeCount: 2 },
        { projectPath: '/code/shop/jobs', folder: 'jobs', servers: [], frameworks: ['Express'], routeCount: 1 }
      ]
    });
    const result = renderConnect();
    await act(() => result.current.chooseFolder());
    expect(result.current.choices.map(({ folder, container }) => [folder, container?.name])).toEqual([[undefined, undefined], ['api', 'api-1'], ['jobs', undefined]]);
  });

  it.each([[{ type: 'file', path: '/a.log' }], [undefined]])('does not ask Docker when the source of logs is %p', async (source) => {
    useServerLogSource.mockReturnValue(source);
    const result = renderConnect();
    await act(() => result.current.chooseFolder());
    expect(listDockerContainers).not.toHaveBeenCalled();
    expect(linkProject).toHaveBeenCalled();
  });

  it('does nothing when the dialog is cancelled, and says when the folder could not be linked', async () => {
    browseDirectory.mockReturnValueOnce(() => Promise.resolve(false));
    const result = renderConnect();
    await act(() => result.current.chooseFolder());
    expect(inspectProject).not.toHaveBeenCalled();

    linkProject.mockRejectedValueOnce(new Error('no'));
    await act(() => result.current.connect({ projectPath: '/code/shop', container: containers[1] }));
    expect(toast.error).toHaveBeenCalledWith('The project folder could not be linked.');
    expect(setServerLogSource).not.toHaveBeenCalled();
  });

  it('matches an address without a port by its protocol', () => {
    expect(containerFor([{ url: 'https://localhost' }], [{ name: 'proxy', ports: [443] }])).toEqual({ name: 'proxy', url: 'https://localhost' });
  });
});
