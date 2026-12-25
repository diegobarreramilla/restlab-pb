import styled from 'styled-components';

const StyledWrapper = styled.button`
  margin-right: 12px;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0.14em;
  text-transform: uppercase;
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
