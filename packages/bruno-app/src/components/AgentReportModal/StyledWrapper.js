import styled from 'styled-components';

const StyledWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: ${(props) => props.theme.font.size.sm};

  .report-hint,
  .report-hidden-count {
    color: ${(props) => props.theme.colors.text.muted};
  }

  .report-text {
    max-height: 55vh;
    overflow: auto;
    margin: 0;
    padding: 10px 12px;
    white-space: pre-wrap;
    word-break: break-word;
    font-family: ${(props) => props.theme.font?.codeFont || 'monospace'};
    font-size: ${(props) => props.theme.font.size.xs};
    border: 1px solid ${(props) => props.theme.border.border1};
    border-radius: 6px;
  }

  .report-hidden {
    padding: 0 3px;
    border-radius: 3px;
    background: ${(props) => props.theme.status.success.background};
    color: color-mix(in srgb, ${(props) => props.theme.status.success.text} 70%, ${(props) => props.theme.text});
  }
`;

export default StyledWrapper;
