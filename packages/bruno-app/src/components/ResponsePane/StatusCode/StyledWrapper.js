import styled from 'styled-components';

const Wrapper = styled.div`
  font-family: var(--ui-mono);
  font-size: 12px;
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
