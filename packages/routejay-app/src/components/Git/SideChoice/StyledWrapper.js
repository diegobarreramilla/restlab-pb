import styled from 'styled-components';

const StyledWrapper = styled.span`
  display: flex;
  flex-shrink: 0;
  border: 1px solid ${(props) => props.theme.input.border};
  border-radius: 6px;
  overflow: hidden;

  .side {
    padding: 2px 10px;
    border: none;
    background: transparent;
    color: ${(props) => props.theme.colors.text.muted};
    font-size: var(--t-font-size-sm);
    cursor: pointer;

    &.chosen {
      background: ${(props) => props.theme.colors.accent};
      color: ${(props) => props.theme.colors.text.white};
    }

    &:focus-visible {
      outline: 1px solid ${(props) => props.theme.colors.accent};
      outline-offset: -3px;
    }
  }
`;

export default StyledWrapper;
