import styled from 'styled-components';

const StyledWrapper = styled.mark`
  padding: 0 3px;
  border-radius: 3px;
  background: ${(props) => props.theme.status.success.background};
  color: color-mix(in srgb, ${(props) => props.theme.status.success.text} 70%, ${(props) => props.theme.text});
`;

export default StyledWrapper;
