import styled from 'styled-components';

const StyledWrapper = styled.div`
  margin-top: 1rem;
  font-size: ${(props) => props.theme.font.size.sm};

  .drift-summary {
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

  .drift-create {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    margin-top: 0.25rem;
    padding: 0 0 0 1.5rem;
    background: transparent;
    border: none;
    color: ${(props) => props.theme.textLink};
    text-align: left;
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }
  }

  .drift-list {
    margin-top: 0.5rem;
    padding-left: 1.5rem;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .drift-row {
    padding: 0.125rem 0;
    overflow-wrap: anywhere;
  }

  .drift-request {
    padding: 0;
    background: transparent;
    border: none;
    color: inherit;
    font: inherit;
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }
  }

  .drift-route {
    color: ${(props) => props.theme.text};
    font-family: var(--ui-mono);
  }

  .drift-location {
    margin-left: 0.5rem;
    font-family: var(--ui-mono);
  }

  .drift-changes {
    margin: 0;
    padding-left: 1rem;
    list-style: disc;
  }

  .drift-commit {
    margin-left: 0.5rem;
  }

  .drift-fix {
    margin-left: 0.5rem;
    color: ${(props) => props.theme.textLink};
    &:hover {
      text-decoration: underline;
    }
  }
`;

export default StyledWrapper;
