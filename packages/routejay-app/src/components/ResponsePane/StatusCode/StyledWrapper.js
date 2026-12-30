import styled from 'styled-components';

const Wrapper = styled.div`
  font-variant-numeric: tabular-nums;
  font-size: var(--t-font-size-sm);
  font-weight: 500;
  white-space: nowrap;

  &.text-ok {
    color: ${(props) => props.theme.requestTabPanel.responseOk};
  }

  &.text-error {
    color: ${(props) => props.theme.requestTabPanel.responseError};
  }
`;

export default Wrapper;
