import styled from 'styled-components';

const Wrapper = styled.div`
  font-family: var(--ui-mono);
  font-size: 12px;
  font-weight: 400;
  color: ${(props) => props.theme.requestTabPanel.responseStatus};
`;

export default Wrapper;
