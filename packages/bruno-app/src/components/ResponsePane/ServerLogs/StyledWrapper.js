import styled from 'styled-components';

const StyledWrapper = styled.div`
  font-size: ${(props) => props.theme.font.size.sm};

  &.log-message {
    padding: 0.5rem 0;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .log-toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
    padding-bottom: 0.5rem;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .log-lines {
    font-family: ${(props) => props.theme.font?.codeFont || 'monospace'};
  }

  .log-line {
    display: flex;
    gap: 0.75rem;
    padding: 1px 0 1px 0.5rem;
    border-left: 2px solid transparent;
    white-space: pre-wrap;
    overflow-wrap: anywhere;

    &.is-stderr .log-text {
      color: ${(props) => props.theme.colors.text.muted};
    }

    &.is-error {
      border-left-color: ${(props) => props.theme.colors.text.danger};

      .log-text {
        color: ${(props) => props.theme.colors.text.danger};
      }
    }
  }

  .log-time {
    flex-shrink: 0;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .log-location {
    padding: 0;
    background: transparent;
    border: none;
    color: ${(props) => props.theme.textLink};
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }
`;

export default StyledWrapper;
