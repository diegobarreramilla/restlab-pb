import '@testing-library/jest-dom';
import React from 'react';
import { render, screen } from '@testing-library/react';
import QueryResponse from 'components/ResponsePane/QueryResponse/index';
import BodyBlock from './index';

jest.mock('components/ResponsePane/QueryResponse/index', () => jest.fn(() => <div data-testid="query-response" />));

describe('Timeline BodyBlock', () => {
  beforeEach(() => QueryResponse.mockClear());

  it('renders the response view for a body held back for size', () => {
    render(<BodyBlock item={{ uid: 'item-1' }} data={null} dataBuffer="" type="response" isLoaded />);

    expect(screen.getByTestId('query-response')).toBeInTheDocument();
  });

  it('says there is no body when there is none', () => {
    render(<BodyBlock item={{ uid: 'item-1' }} data={null} dataBuffer="" type="response" />);

    expect(screen.getByText('No Body')).toBeInTheDocument();
    expect(QueryResponse).not.toHaveBeenCalled();
  });

  it('hands on the bytes of a sent body as base64, which is what the response view reads', () => {
    const form = 'name=ñ&oauth_consumer_key=key_1';
    render(<BodyBlock item={{ uid: 'item-1' }} data={form} dataBuffer={new Uint8Array(Buffer.from(form))} type="request" />);

    expect(Buffer.from(QueryResponse.mock.calls[0][0].dataBuffer, 'base64').toString()).toBe(form);
  });
});
