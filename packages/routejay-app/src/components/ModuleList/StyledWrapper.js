import styled from 'styled-components';

const StyledWrapper = styled.nav`
  display: flex;
  flex-direction: column;
  flex: 0 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 6px 8px 14px;

  .module-row {
    position: relative;
    flex-shrink: 0;
  }

  .module {
    display: flex;
    width: 100%;
    align-items: baseline;
    justify-content: space-between;
    gap: 14px;
    padding: 5px 10px;
    border-radius: var(--t-border-radius-base);
    font-size: var(--t-font-size-base);
    line-height: 20px;
    color: var(--t-colors-text-muted);
    white-space: nowrap;

    &:hover {
      color: var(--t-text);
    }

    &:focus-visible {
      outline: 2px solid var(--t-brand);
      outline-offset: -2px;
    }

    &.active {
      background: ${(props) => props.theme.sidebar.collection.item.hoverBg};
      color: var(--t-text);
      font-weight: 500;
    }
  }

  .module-fact {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: var(--t-font-size-xs);
    font-weight: 400;
    color: var(--t-colors-text-muted);
  }

  .bad {
    color: var(--t-colors-text-danger);
  }

  &.inline {
    flex: 0 0 auto;
    overflow: visible;
    flex-direction: row;
    align-items: center;
    padding: 0;
    -webkit-app-region: no-drag;

    .module {
      padding: 3px 10px;
      font-size: var(--t-font-size-sm);
    }
  }
`;

export default StyledWrapper;
