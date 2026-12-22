import styled from 'styled-components';

// Keep in step with FailureExplanation/StyledWrapper.js: the two cards sit together in the alerts section.
const StyledWrapper = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  padding: 0.75rem;
  line-height: 1.25rem;
  color: ${(props) => props.theme.text};
  background-color: ${(props) => props.theme.background.base};
  border: 1px solid ${(props) => props.theme.border.subtle};
  border-radius: ${(props) => props.theme.border.radius.base};

  .findings-icon {
    flex-shrink: 0;
    margin-top: 0.125rem;
    color: ${(props) => props.theme.colors.text.warning};
  }

  .findings-body {
    flex: 1;
    min-width: 0;
  }

  ul {
    margin: 0.25rem 0 0;
    padding-left: 1.25rem;
    list-style: disc;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .close-button {
    flex-shrink: 0;
  }
`;

export default StyledWrapper;
