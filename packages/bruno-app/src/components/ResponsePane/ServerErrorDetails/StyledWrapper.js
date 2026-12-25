import styled from 'styled-components';

const StyledWrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.375rem;
  margin-top: 0.5rem;

  .cause {
    width: 100%;
    padding: 0.5rem 0.75rem;
    border-left: 2px solid ${(props) => props.theme.colors.text.danger};
    background: ${(props) => props.theme.background.mantle};
  }

  .cause-origin,
  .detail-row {
    color: ${(props) => props.theme.colors.text.muted};
    overflow-wrap: anywhere;
  }

  .cause-text {
    font-family: ${(props) => props.theme.font.codeFont || 'monospace'};
    overflow-wrap: anywhere;
    user-select: text;
  }

  .detail-row code {
    user-select: text;
  }

  .detail-action {
    padding: 0;
    border: none;
    background: none;
    font: inherit;
    text-align: left;
    color: ${(props) => props.theme.textLink};
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;
    overflow-wrap: anywhere;
  }
`;

export default StyledWrapper;
