import styled from 'styled-components';

const StyledWrapper = styled.button`
  position: absolute;
  top: 5px;
  right: 10px;
  border-radius: var(--t-border-radius-base);
  font-size: var(--t-font-size-xs);
  line-height: 20px;
  color: var(--t-colors-text-muted);

  &:hover {
    color: var(--t-text);
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid var(--t-brand);
  }
`;

export default StyledWrapper;
