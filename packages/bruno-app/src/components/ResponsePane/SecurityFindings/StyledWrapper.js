import styled from 'styled-components';
import FailureExplanationWrapper from '../FailureExplanation/StyledWrapper';

// The same boxed card as the failure explanation it sits next to, with a warning icon and a list.
const StyledWrapper = styled(FailureExplanationWrapper)`
  .explanation-icon {
    color: ${(props) => props.theme.colors.text.warning};
  }

  ul {
    margin: 0.25rem 0 0;
    padding-left: 1.25rem;
    list-style: disc;
    color: ${(props) => props.theme.colors.text.muted};
  }
`;

export default StyledWrapper;
