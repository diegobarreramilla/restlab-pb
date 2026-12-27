import styled from 'styled-components';

const StyledWrapper = styled.div`
  display: flex;
  align-self: stretch;
  min-width: 4.1rem;
  flex-shrink: 0;

  > div {
    display: flex;
    flex: 1;
  }

  button {
    width: 100%;
    height: 100%;
  }

  .send-shortcut {
    margin-left: 8px;
    font-variant-numeric: tabular-nums;
    font-size: var(--t-font-size-xs);
    opacity: 0.7;
  }
`;

export default StyledWrapper;
