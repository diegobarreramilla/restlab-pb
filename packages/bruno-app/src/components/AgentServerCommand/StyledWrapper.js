import styled from 'styled-components';

const StyledWrapper = styled.div`
  .command-header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.75rem;
    margin-bottom: 0.25rem;
  }

  .command-copy {
    flex-shrink: 0;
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

  .command-code {
    margin: 0;
    padding: 0.5rem 0.75rem;
    border: 1px solid ${(props) => props.theme.border.border1};
    border-radius: ${(props) => props.theme.border.radius.sm};
    font-family: ${(props) => props.theme.font?.codeFont || 'monospace'};
    font-size: ${(props) => props.theme.font.size.xs};
    white-space: pre-wrap;
    word-break: break-all;
  }
`;

export default StyledWrapper;
