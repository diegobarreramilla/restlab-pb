import styled from 'styled-components';

const StyledWrapper = styled.div`
  color: ${(props) => props.theme.text};

  .agent-section-title {
    text-transform: uppercase;
    font-size: ${(props) => props.theme.font.size.sm};
    letter-spacing: 0.05em;
    color: ${(props) => props.theme.colors.text.muted};
    margin-bottom: 0.75rem;
  }

  .agent-item {
    border: 1px solid ${(props) => props.theme.border.border1};
    border-radius: ${(props) => props.theme.border.radius.md};
    margin-bottom: 1rem;
    overflow: hidden;
  }

  .agent-item-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.75rem 1rem;
    background: ${(props) => props.theme.background.surface0};
    border-bottom: 1px solid ${(props) => props.theme.border.border1};
  }

  .agent-item-title {
    font-size: ${(props) => props.theme.font.size.md};
    font-weight: 600;
  }

  .agent-item-body {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
    padding: 0.75rem 1rem;
  }

  .agent-description {
    color: ${(props) => props.theme.colors.text.muted};
    line-height: 1.45;
  }

  .agent-error {
    color: ${(props) => props.theme.colors.text.danger};
  }

  .agent-field {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .agent-port {
    width: 7rem;
  }

  .agent-block-header {
    display: flex;
    justify-content: space-between;
    margin-bottom: 0.25rem;
  }

  .agent-code {
    margin: 0;
    padding: 0.5rem 0.75rem;
    border: 1px solid ${(props) => props.theme.border.border1};
    border-radius: ${(props) => props.theme.border.radius.sm};
    font-family: ${(props) => props.theme.font?.codeFont || 'monospace'};
    font-size: ${(props) => props.theme.font.size.xs};
    white-space: pre-wrap;
    word-break: break-all;
  }

  .agent-link {
    align-self: flex-start;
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
`;

export default StyledWrapper;
