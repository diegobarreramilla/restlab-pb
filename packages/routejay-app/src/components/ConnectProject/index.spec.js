import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import themes from 'themes/index';
import ConnectProject from './index';

const container = { name: 'api-1', url: 'http://localhost:4100' };
const choices = [
  { projectPath: '/code/shop', container: null },
  { projectPath: '/code/shop/api', folder: 'api', frameworks: ['Express'], routeCount: 2, container },
  { projectPath: '/code/shop/jobs', folder: 'jobs', frameworks: ['Flask'], routeCount: 1, container: null }
];
const renderModal = (props) => {
  const onConnect = jest.fn();
  render(<ThemeProvider theme={themes.light}><ConnectProject choices={choices} onConnect={onConnect} onClose={jest.fn()} {...props} /></ThemeProvider>);
  return onConnect;
};
const confirm = () => fireEvent.click(screen.getByTestId('connect-project-modal-submit-btn'));

describe('ConnectProject', () => {
  it('connects the backend chosen, with the container that answers for it', () => {
    const onConnect = renderModal();
    expect(screen.queryByTestId('connect-project-container')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: /^api\// }));
    expect(screen.getByTestId('connect-project-container')).toHaveTextContent('api-1');
    confirm();
    expect(onConnect).toHaveBeenCalledWith({ projectPath: '/code/shop/api', container });
  });

  it('leaves the logs out when the user unticks them', () => {
    const onConnect = renderModal({ choices: [{ projectPath: '/code/shop', container }] });
    expect(screen.queryByRole('radio')).toBeNull();
    fireEvent.click(screen.getByRole('checkbox'));
    confirm();
    expect(onConnect).toHaveBeenCalledWith({ projectPath: '/code/shop', container: null });
  });
});
