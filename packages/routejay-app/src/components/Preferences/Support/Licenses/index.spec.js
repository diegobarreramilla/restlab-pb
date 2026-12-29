import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import toast from 'react-hot-toast';
import Licenses from './index';

jest.mock('utils/common/ipc', () => ({ callIpc: jest.fn() }));
jest.mock('react-hot-toast', () => ({ __esModule: true, default: { error: jest.fn() } }));
const { callIpc } = jest.requireMock('utils/common/ipc');

describe('Licenses', () => {
  it('opens the licenses of the packages the app ships', () => {
    callIpc.mockResolvedValue();
    render(<Licenses />);
    fireEvent.click(screen.getByTestId('support-licenses'));
    expect(callIpc).toHaveBeenCalledWith('renderer:open-third-party-licenses');
  });

  it('says so when they cannot be opened', async () => {
    callIpc.mockRejectedValue(new Error('missing'));
    render(<Licenses />);
    fireEvent.click(screen.getByTestId('support-licenses'));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not open the licenses'));
  });
});
