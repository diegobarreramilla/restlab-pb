import styled from 'styled-components';

const StyledWrapper = styled.div`
  margin-top: 1rem;
  font-size: ${(props) => props.theme.font.size.sm};

  .project-summary {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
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

  /* Unlinked, the block stands apart from the plain rows above it (location, version): the one step that
     makes the URL bar suggest the backend's routes. */
  .project-link {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.5rem;
    padding: 0;
    background: transparent;
    border: none;
    color: ${(props) => props.theme.colors.text.muted};
    font: inherit;
    text-align: left;
    cursor: pointer;

    &:hover {
      color: ${(props) => props.theme.text};
    }
  }

  .project-link-action {
    color: ${(props) => props.theme.textLink};
  }

  .project-environment {
    margin-top: 0.375rem;
    padding-left: 1.5rem;
  }

  .project-name {
    color: ${(props) => props.theme.text};
  }

  .project-details {
    margin-top: 0.5rem;
    padding-left: 1.5rem;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .project-row {
    padding: 0.125rem 0;
    overflow-wrap: anywhere;
  }

  .project-code {
    color: ${(props) => props.theme.text};
    font-family: var(--ui-mono);
  }

  .project-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    margin-top: 0.375rem;

    button {
      padding: 0;
      background: transparent;
      border: none;
      color: ${(props) => props.theme.textLink};
      font: inherit;
      cursor: pointer;

      &:hover {
        text-decoration: underline;
      }
    }
  }
`;

export default StyledWrapper;
