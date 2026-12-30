import styled from 'styled-components';

const StyledWrapper = styled.div`
  margin-top: 1.25rem;
  padding-bottom: 1.25rem;
  border-bottom: 1px solid ${(props) => props.theme.border.border1};
  font-size: ${(props) => props.theme.font.size.sm};

  .project-heading {
    font-size: ${(props) => props.theme.font.size.base};
    font-weight: 500;
  }

  /* The three parts keep one rhythm, whatever margin each has on its own */
  > * + * {
    margin-top: 0.625rem;
  }

  .agent-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.5rem;
    padding: 0;
    background: transparent;
    border: none;
    color: ${(props) => props.theme.colors.text.muted};
    text-align: left;
    cursor: pointer;

    &:hover {
      color: ${(props) => props.theme.text};
    }
  }

  .agent-action {
    color: ${(props) => props.theme.textLink};
  }
`;

export default StyledWrapper;
