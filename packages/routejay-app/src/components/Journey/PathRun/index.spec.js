import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { openRequestsInRunner } from 'providers/ReduxStore/slices/collections/actions';
import PathRun from './index';

jest.mock('react-redux', () => ({ useDispatch: () => jest.fn() }));
jest.mock('providers/ReduxStore/slices/collections/actions', () => ({ openRequestsInRunner: jest.fn() }));
jest.mock('hooks/useClearStoredRunnerExchanges', () => () => async () => {});
jest.mock('ui/Button', () => ({ children, onClick, disabled, ...rest }) => <button onClick={onClick} disabled={disabled} data-testid={rest['data-testid']}>{children}</button>);

const step = (uid, type = 'http-request') => ({ uid, type, name: uid, pathname: `/shop/${uid}.bru` });
const collection = { uid: 'c', pathname: '/shop', environments: [{ uid: 'e', name: 'Local' }], activeEnvironmentUid: 'e' };

beforeEach(() => jest.clearAllMocks());

test('takes the steps to the runner in order', async () => {
  render(<PathRun collection={collection} items={[step('login'), step('list')]} />);
  fireEvent.click(screen.getByTestId('journey-open-runner'));
  await waitFor(() => expect(openRequestsInRunner).toHaveBeenCalledWith('c', ['login', 'list']));
});

test('copies the command with the chosen environment', async () => {
  const writeText = jest.fn(async () => {});
  Object.assign(navigator, { clipboard: { writeText } });
  render(<PathRun collection={collection} items={[step('login'), step('list')]} />);
  fireEvent.click(screen.getByTestId('journey-copy-command'));
  await waitFor(() => expect(writeText).toHaveBeenCalledWith('routejay run login.bru list.bru --env Local'));
});

test('does not touch a run that is under way', () => {
  render(<PathRun collection={{ ...collection, runnerResult: { info: { status: 'started' } } }} items={[step('login')]} />);
  expect(screen.getByTestId('journey-open-runner')).toBeDisabled();
});

test('is not offered for a path with a step the runner cannot run', () => {
  const { container } = render(<PathRun collection={collection} items={[step('login'), step('chat', 'ws-request')]} />);
  expect(container).toBeEmptyDOMElement();
});
