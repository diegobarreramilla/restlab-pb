import styled, { keyframes } from 'styled-components';

const travel = keyframes`
  from { background-position: 0 0; }
  to { background-position: 16px 0; }
`;

// Amber has one meaning here: the value is there and travels. The rest of the thread stays neutral.
const StyledWrapper = styled.div`
  .thread-row {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 0 16px;
  }

  .thread-line {
    display: flex;
    align-items: flex-start;
    flex: 1 1 auto;
    min-width: 0;
    margin: 0;
    padding: 12px 0 11px;
    list-style: none;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .thread-line li {
    flex: 0 0 auto;
  }

  .thread-line button,
  .thread-values,
  .thread-send,
  .origin-link {
    border: 0;
    background: none;
    padding: 0;
    color: inherit;
    text-align: left;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid var(--t-brand);
      outline-offset: 3px;
      border-radius: 3px;
    }
  }

  .station button,
  .source button {
    display: flex;
    flex-direction: column;
    gap: 3px;
    max-width: 148px;
  }

  .station-name {
    display: block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--t-font-size-base);
    line-height: 20px;
    color: var(--t-colors-text-muted);
  }

  .station button:hover .station-name,
  .source button:hover .station-name {
    color: var(--t-text);
  }

  .station.current .station-name {
    font-size: var(--t-font-size-lg);
    font-weight: 600;
    letter-spacing: -0.01em;
    color: var(--t-text);
  }

  .station.current button {
    max-width: 240px;
  }

  .station-detail {
    display: flex;
    gap: 7px;
    font-size: var(--t-font-size-xs);
    line-height: 14px;
    color: var(--t-colors-text-muted);
    white-space: nowrap;
  }

  .method,
  .outcome {
    font-variant-numeric: tabular-nums;
  }

  .outcome.ok {
    color: var(--t-colors-text-green);
  }

  .outcome.failed {
    color: var(--t-colors-text-danger);
  }

  .link {
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    min-width: 52px;
    margin: 0 12px;
    padding-top: 10px;
  }

  .link::before {
    content: '';
    height: 1px;
    background: repeating-linear-gradient(90deg, var(--t-border-border2) 0 4px, transparent 4px 8px);
  }

  .link.full::before {
    background: var(--t-brand);
  }

  .link-names {
    padding-top: 6px;
    font-family: var(--ui-mono);
    font-size: var(--t-font-size-xs);
    line-height: 14px;
    text-align: center;
    color: var(--t-colors-text-muted);
    white-space: nowrap;
  }

  .link.full .link-names {
    color: var(--t-text);
  }

  .link:has(+ .station.sending)::before {
    background: repeating-linear-gradient(90deg, var(--t-brand) 0 8px, transparent 8px 16px);
    background-size: 16px 1px;
    animation: ${travel} 0.5s linear infinite;
  }

  .more {
    align-self: center;
    padding: 0 0 0 14px;
    font-size: var(--t-font-size-sm);
    color: var(--t-colors-text-muted);
    white-space: nowrap;

    button:hover {
      color: var(--t-text);
      text-decoration: underline;
    }
  }

  .thread-actions {
    display: flex;
    align-items: center;
    flex: 0 0 auto;
    gap: 14px;
    font-size: var(--t-font-size-sm);
    white-space: nowrap;
  }

  .thread-values {
    color: var(--t-colors-text-muted);

    &:hover,
    &[aria-expanded='true'] {
      color: var(--t-text);
    }

    &.missing {
      color: var(--t-colors-text-danger);
    }
  }

  .thread-send {
    height: 30px;
    padding: 0 12px;
    border: 1px solid var(--t-border-border2);
    border-radius: var(--t-border-radius-base);
    color: var(--t-text);

    &:hover:not(:disabled) {
      border-color: var(--t-brand);
    }

    &:disabled {
      opacity: 0.6;
      cursor: default;
    }
  }

  .values {
    max-height: 220px;
    overflow-y: auto;
    padding: 0 16px 14px;

    table {
      width: 100%;
      table-layout: fixed;
      border-collapse: collapse;
      font-size: var(--t-font-size-sm);
    }

    th {
      padding: 6px 12px 6px 0;
      font-weight: 400;
      font-size: var(--t-font-size-xs);
      text-align: left;
      color: var(--t-colors-text-muted);
    }

    td {
      padding: 7px 12px 7px 0;
      border-top: 1px solid var(--t-border-border0);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .value-name,
    .value-text {
      font-family: var(--ui-mono);
      font-size: var(--t-font-size-sm);
    }

    .empty .value-text,
    .origin-link.missing {
      color: var(--t-colors-text-danger);
    }
  }

  .origin-link {
    text-decoration: underline;
    text-decoration-color: var(--t-border-border2);
    text-underline-offset: 3px;

    &:hover {
      text-decoration-color: currentColor;
    }
  }

  @media (max-width: 1000px) {
    .thread-row {
      flex-wrap: wrap;
      gap: 0 16px;
    }

    .thread-actions {
      width: 100%;
      padding-bottom: 10px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .link::before {
      animation: none !important;
    }
  }
`;

export default StyledWrapper;
