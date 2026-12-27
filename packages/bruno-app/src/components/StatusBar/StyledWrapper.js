import styled from 'styled-components';

const StyledWrapper = styled.div`
  .status-bar {
    display: flex;
    align-items: stretch;
    height: 1.875rem;
    padding: 0 8px;
    background: ${(props) => props.theme.sidebar.bg};
    color: ${(props) => props.theme.statusBar.color};
    font-size: var(--t-font-size-xs);
    user-select: none;
    position: relative;
    overflow: hidden;
  }

  .segment {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0 10px;
    white-space: nowrap;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;

    &.push {
      margin-left: auto;
    }
  }

  .segment-button {
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;

    &:hover {
      color: var(--t-text);
    }

    &:focus-visible {
      outline: 1px solid var(--t-brand);
      outline-offset: -2px;
    }
  }

  .error-count {
    color: ${(props) => props.theme.colors.text.danger};
  }
`;

export default StyledWrapper;
