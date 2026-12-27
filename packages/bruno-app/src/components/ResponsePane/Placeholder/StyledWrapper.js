import styled from 'styled-components';

const StyledWrapper = styled.div`
  width: 100%;
  max-width: 400px;
  padding: 56px 28px 24px;

  h2 {
    margin: 0 0 22px;
    font-size: var(--t-font-size-lg);
    font-weight: 600;
    letter-spacing: -0.01em;
    color: var(--t-text);
  }

  .shortcut {
    display: flex;
    justify-content: space-between;
    gap: 20px;
    padding: 9px 0;
    border-top: 1px solid var(--t-border-border0);
    color: var(--t-colors-text-muted);
  }

  .shortcut-keys {
    font-variant-numeric: tabular-nums;
    font-size: var(--t-font-size-sm);
    white-space: nowrap;
  }

  &.vertical-layout {
    padding-top: 20px;
  }
`;

export default StyledWrapper;
