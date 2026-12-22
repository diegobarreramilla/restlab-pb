import styled from 'styled-components';

const StyledWrapper = styled.div`
  .status-bar {
    display: flex;
    align-items: stretch;
    height: 1.625rem;
    background: ${(props) => props.theme.sidebar.bg};
    border-top: 1px solid ${(props) => props.theme.statusBar.border};
    color: ${(props) => props.theme.statusBar.color};
    font-family: var(--ui-mono);
    font-size: 10.5px;
    user-select: none;
    position: relative;
    overflow: hidden;
  }

  /* Segments are separated by 1 px rules; the first one on the right also gets a rule on its left. */
  .segment {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0 12px;
    border-right: 1px solid ${(props) => props.theme.statusBar.border};
    white-space: nowrap;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;

    &.push {
      margin-left: auto;
      border-left: 1px solid ${(props) => props.theme.statusBar.border};
    }

    &:last-child {
      border-right: none;
    }
  }

  .segment-button {
    border-top: none;
    border-bottom: none;
    border-left: none;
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
