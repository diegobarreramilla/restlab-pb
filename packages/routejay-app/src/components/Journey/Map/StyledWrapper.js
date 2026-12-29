import styled from 'styled-components';

const StyledWrapper = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;

  header {
    flex-wrap: wrap;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 24px;
    padding: 24px 28px 18px;
  }

  .header-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  h1 {
    margin: 0;
    font-size: var(--text-title);
    font-weight: 600;
    line-height: 30px;
    letter-spacing: -0.02em;
  }

  header p {
    margin: 2px 0 0;
    color: var(--t-colors-text-muted);
  }

  input[type='search'] {
    width: 240px;
    height: 32px;
    padding: 0 11px;
    border: 1px solid var(--t-border-border2);
    border-radius: var(--t-border-radius-base);
    background: transparent;
    color: var(--t-text);

    &:focus {
      outline: none;
      border-color: var(--t-brand);
    }
  }

  .content {
    display: flex;
    flex: 1 1 auto;
    min-height: 0;
    border-top: 1px solid var(--t-border-border0);
  }

  .board {
    flex: 1 1 auto;
    min-width: 0;
    overflow: auto;
  }

  .canvas {
    position: relative;
    min-width: 100%;
  }

  .canvas svg {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: visible;
  }

  .thread path {
    fill: none;
    stroke: var(--t-border-border2);
    stroke-width: 1.25;
    stroke-dasharray: 4 4;
  }

  .thread text {
    fill: var(--t-colors-text-muted);
    font-family: var(--ui-mono);
    font-size: var(--t-font-size-xs);
    paint-order: stroke;
    stroke: var(--t-bg);
    stroke-width: 5px;
  }

  .thread.full path {
    stroke: var(--t-brand);
    stroke-dasharray: none;
  }

  .thread.dimmed {
    opacity: 0.25;
  }

  .card {
    position: absolute;
    top: 0;
    left: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 4px;
    padding: 0 14px;
    border: 1px solid var(--t-border-border1);
    border-radius: var(--t-border-radius-base);
    background: var(--t-background-mantle, var(--t-bg));
    color: var(--t-text);
    text-align: left;
    cursor: pointer;
    transition: border-color 0.12s ease, opacity 0.12s ease;

    &:hover {
      border-color: var(--t-colors-text-muted);
    }

    &:focus-visible {
      outline: 2px solid var(--t-brand);
      outline-offset: 2px;
    }

    &.selected {
      border-color: var(--t-brand);
      box-shadow: 0 0 0 1px var(--t-brand);
    }

    &.dimmed {
      opacity: 0.35;
    }
  }

  .card-name {
    width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 500;
  }

  .card-detail {
    display: flex;
    gap: 8px;
    width: 100%;
    font-size: var(--t-font-size-xs);
    color: var(--t-colors-text-muted);
  }

  .card-folder {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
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

  .loose {
    padding: 20px 28px 28px;
    border-top: 1px solid var(--t-border-border0);

    h3 {
      margin: 0 0 10px;
      font-size: var(--t-font-size-base);
      font-weight: 500;
    }

    ul {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
      gap: 2px 20px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li button {
      width: 100%;
      padding: 5px 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      text-align: left;
      color: var(--t-colors-text-muted);

      &:hover {
        color: var(--t-text);
      }
    }

    .method {
      display: inline-block;
      min-width: 46px;
      font-size: var(--t-font-size-xs);
    }

    .all {
      margin-top: 10px;
      text-decoration: underline;
      text-underline-offset: 3px;
    }
  }

  .empty {
    max-width: 440px;
    padding: 56px 28px;

    h2 {
      margin: 0 0 8px;
      font-size: var(--t-font-size-lg);
      font-weight: 600;
    }

    p {
      margin: 0;
      line-height: 1.6;
      color: var(--t-colors-text-muted);
    }
  }

  .no-match {
    padding: 0 28px 28px;
    color: var(--t-colors-text-muted);
  }

  .details {
    flex: 0 0 296px;
    overflow-y: auto;
    padding: 22px 22px 28px;
    border-left: 1px solid var(--t-border-border0);

    h2 {
      margin: 0;
      font-size: var(--t-font-size-lg);
      font-weight: 600;
      letter-spacing: -0.01em;
      overflow-wrap: anywhere;
    }

    h3 {
      margin: 24px 0 4px;
      font-size: var(--t-font-size-sm);
      font-weight: 400;
      color: var(--t-colors-text-muted);
    }

    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      justify-content: space-between;
      gap: 14px;
      padding: 7px 0;
      border-bottom: 1px solid var(--t-border-border0);
    }

    li > * {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    li button {
      text-align: right;
      text-decoration: underline;
      text-decoration-color: var(--t-border-border2);
      text-underline-offset: 3px;
    }

    code {
      font-family: var(--ui-mono);
      font-size: var(--t-font-size-sm);
      color: var(--t-colors-text-muted);
    }

    code.there {
      color: var(--t-text);
    }

    .missing {
      color: var(--t-colors-text-danger);
    }

    .nothing {
      margin: 6px 0 0;
    }
  }

  .details-url {
    margin: 6px 0 16px;
    font-family: var(--ui-mono);
    font-size: var(--t-font-size-sm);
    overflow-wrap: anywhere;
    color: var(--t-colors-text-muted);
  }

  .details-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  @media (max-width: 1000px) {
    .details {
      flex-basis: 240px;
    }
  }
`;

export default StyledWrapper;
