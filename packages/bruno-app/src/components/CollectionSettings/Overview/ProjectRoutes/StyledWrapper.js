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
    align-items: baseline;
    justify-content: space-between;
    gap: 0.75rem;
    width: 100%;
    padding: 0.5rem 0.75rem;
    border: 1px solid ${(props) => props.theme.border.border1};
    border-left: 2px solid ${(props) => props.theme.colors.accent};
    border-radius: 4px;
    background: ${(props) => props.theme.colors.accent}0d;
    color: ${(props) => props.theme.text};
    font: inherit;
    text-align: left;
    cursor: pointer;

    &:hover {
      background: ${(props) => props.theme.colors.accent}1a;
    }
  }

  .project-link-action {
    flex-shrink: 0;
    color: ${(props) => props.theme.colors.accent};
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
    font-family: ${(props) => props.theme.font?.codeFont || 'monospace'};
  }

  .project-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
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
