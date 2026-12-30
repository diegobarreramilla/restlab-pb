import { renderHook } from '@testing-library/react';
import { useSelector } from 'react-redux';
import useOpenApiRoutes from './index';

jest.mock('react-redux', () => ({
  useSelector: jest.fn()
}));

jest.mock('hooks/useProjectRoutes', () => () => null);

const describeApi = (title, path) => ({
  openapi: '3.0.0',
  info: { title, version: '1.0.0' },
  paths: { [path]: { get: { summary: `List ${title}` } } }
});

const PETS = { uid: 's1', name: 'Pets API', pathname: '/ws/pets.yaml', json: describeApi('Pets API', '/pets') };
const SHOP = { uid: 's2', name: 'Shop API', pathname: '/other/shop.yaml', json: describeApi('Shop API', '/orders') };

const mockState = ({ listed, loaded }) => {
  const state = {
    apiSpec: { apiSpecs: loaded },
    workspaces: {
      activeWorkspaceUid: 'w1',
      workspaces: [{ uid: 'w1', apiSpecs: listed.map((apiSpec) => ({ name: apiSpec.name, path: apiSpec.pathname })) }]
    }
  };
  useSelector.mockImplementation((selector) => selector(state));
};

const COLLECTION = { name: 'shop', pathname: '/ws/shop', routejayConfig: {} };

describe('useOpenApiRoutes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('offers the routes of the descriptions listed in the active workspace', () => {
    mockState({ listed: [PETS], loaded: [PETS] });

    const { result } = renderHook(() => useOpenApiRoutes(COLLECTION));

    expect(result.current.map((route) => route.path)).toEqual(['/pets']);
  });

  it('leaves out a description that is still loaded but no longer listed in the workspace', () => {
    mockState({ listed: [PETS], loaded: [PETS, SHOP] });

    const { result } = renderHook(() => useOpenApiRoutes(COLLECTION));

    expect(result.current.map((route) => route.path)).toEqual(['/pets']);
  });

  it('offers nothing once every description has been removed from the workspace', () => {
    mockState({ listed: [], loaded: [PETS] });

    const { result } = renderHook(() => useOpenApiRoutes(COLLECTION));

    expect(result.current).toEqual([]);
  });
});
