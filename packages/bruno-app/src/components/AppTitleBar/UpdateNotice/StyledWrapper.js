import styled from 'styled-components';

const StyledWrapper = styled.button`
  margin-right: 12px;
  font-size: var(--t-font-size-xs);
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  color: color-mix(in srgb, ${(props) => props.theme.status.info.text} 70%, ${(props) => props.theme.text});
  background: none;
  border: none;
  cursor: pointer;

  &[data-mandatory='true'] {
    color: color-mix(in srgb, ${(props) => props.theme.status.warning.text} 70%, ${(props) => props.theme.text});
  }

  &:hover {
    text-decoration: underline;
  }
`;

export default StyledWrapper;
