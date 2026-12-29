import styled from 'styled-components';

const Wrapper = styled.div`
  font-variant-numeric: tabular-nums;
  font-size: var(--t-font-size-sm);
  font-weight: 400;
  color: ${(props) => props.theme.requestTabPanel.responseStatus};
`;

export default Wrapper;
