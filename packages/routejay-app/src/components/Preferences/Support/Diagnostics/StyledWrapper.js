import styled from 'styled-components';

const StyledWrapper = styled.section`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;

  .diagnostics-description {
    font-size: var(--t-font-size-sm);
    line-height: 1.45;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .diagnostics-text {
    margin: 0;
    padding: 0.75rem 1rem;
    font-family: var(--ui-mono);
    font-size: var(--t-font-size-sm);
    line-height: 1.5;
    white-space: pre-wrap;
    border: 1px solid ${(props) => props.theme.border.border1};
    border-radius: ${(props) => props.theme.border.radius.md};
    background: ${(props) => props.theme.background.surface0};
    user-select: text;
  }
`;

export default StyledWrapper;
