import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import toast from 'react-hot-toast';
import { useDispatch, useSelector } from 'react-redux';
import WorkspaceOverview from './index';

jest.mock('react-redux', () => ({ useDispatch: jest.fn(), useSelector: jest.fn() }));
jest.mock('react-hot-toast', () => ({ __esModule: true, default: { error: jest.fn(), success: jest.fn() } }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key }) }));
jest.mock('providers/ReduxStore/slices/collections/actions', () => ({ importCollection: jest.fn(), importCollectionFromZip: jest.fn() }));
jest.mock('providers/ReduxStore/slices/workspaces/actions', () => ({ createScratchRequest: jest.fn() }));
jest.mock('providers/ReduxStore/slices/app', () => ({ setIsOpeningCollection: jest.fn() }));
jest.mock('hooks/usePostmanPackagePrompt', () => () => ({ postmanPackagePrompt: null, clearPostmanPackagePrompt: jest.fn(), handleImportResolved: jest.fn() }));
jest.mock('utils/workspaces', () => ({ getWorkspaceDisplayName: () => 'Workspace' }));
jest.mock('ui/Button', () => ({ children, onClick }) => <button onClick={onClick}>{children}</button>);
jest.mock('components/Sidebar/CreateCollection', () => () => null);
jest.mock('components/Sidebar/BulkImportCollectionLocation', () => () => null);
jest.mock('components/Sidebar/CloneGitRespository', () => () => null);
jest.mock('components/Sidebar/PostmanPackageReport', () => () => null);
jest.mock('components/Sidebar/ImportCollection', () => ({ handleSubmit }) => (
  <button onClick={() => handleSubmit({ rawData: { zipFilePath: '/tmp/broken.zip' }, type: 'routejay-zip' })}>choose zip</button>
));
jest.mock('components/Sidebar/ImportCollectionLocation', () => ({ handleSubmit }) => (
  <button onClick={() => handleSubmit({ zipFilePath: '/tmp/broken.zip' }, '/tmp', { isZipImport: true })}>choose location</button>
));
jest.mock('./CollectionsList', () => () => null);
jest.mock('./ComingFromCard', () => ({ __esModule: true, default: () => null, dismissComingFromCard: jest.fn() }));
jest.mock('../WorkspaceDocs', () => () => null);
jest.mock('./StyledWrapper', () => ({ children }) => <div>{children}</div>);

describe('WorkspaceOverview: a collection import that fails', () => {
  it('says why, and leaves the dialog open to try again', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    useSelector.mockImplementation((selector) => selector({ globalEnvironments: { globalEnvironments: [] } }));
    useDispatch.mockReturnValue(() => Promise.reject(new Error('Error invoking remote method \'renderer:import-collection-zip\': Error: Not a valid collection')));

    render(<WorkspaceOverview workspace={{ pathname: '/ws', collections: [] }} />);
    fireEvent.click(screen.getByText('COMMON.IMPORT_COLLECTION'));
    fireEvent.click(screen.getByText('choose zip'));
    fireEvent.click(screen.getByText('choose location'));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Not a valid collection'));
    expect(screen.getByText('choose location')).toBeInTheDocument();
  });
});
