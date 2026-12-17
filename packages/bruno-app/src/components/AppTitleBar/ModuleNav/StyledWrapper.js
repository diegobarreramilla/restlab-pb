import styled from 'styled-components';

const StyledWrapper = styled.nav`
  display: flex;
  align-items: stretch;
  height: 100%;
  -webkit-app-region: no-drag;

  .module {
    display: flex;
    align-items: center;
    padding: 0 10px;
    font-size: 12px;
    color: var(--t-colors-text-muted);
    border-bottom: 1px solid transparent;
    white-space: nowrap;

    &:hover {
      color: var(--t-text);
    }

    &:focus-visible {
      outline: 1px solid var(--t-brand);
      outline-offset: -1px;
    }

    &.active {
      color: var(--t-text);
      border-bottom-color: var(--t-brand);
    }
  }
`;

export default StyledWrapper;
