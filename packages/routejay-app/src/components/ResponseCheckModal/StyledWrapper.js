import styled from 'styled-components';

const StyledWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
  font-size: ${(props) => props.theme.font.size.sm};

  .check-hint {
    color: ${(props) => props.theme.colors.text.muted};
  }

  .check-title {
    margin-bottom: 0.25rem;
    font-weight: 500;
  }

  .check-row {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    min-width: 0;

    input {
      flex-shrink: 0;
      align-self: center;
    }
  }

  .check-values,
  .check-loose,
  .check-code {
    margin: 0.25rem 0 0;
    padding: 0.5rem 0.625rem;
    overflow: auto;
    border: 1px solid ${(props) => props.theme.border.subtle};
    border-radius: ${(props) => props.theme.border.radius.base};
  }

  .check-values,
  .check-loose {
    max-height: 9rem;
    list-style: none;
  }

  .check-path,
  .check-value,
  .check-code {
    font-family: var(--ui-mono);
    font-size: var(--t-font-size-sm);
  }

  .check-path {
    flex-shrink: 0;
    max-width: 50%;
    overflow-wrap: anywhere;
  }

  .check-value {
    min-width: 0;
    overflow: hidden;
    color: ${(props) => props.theme.colors.text.muted};
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .check-code {
    max-height: 14rem;
    line-height: 1.5;
    white-space: pre;
  }
`;

export default StyledWrapper;
