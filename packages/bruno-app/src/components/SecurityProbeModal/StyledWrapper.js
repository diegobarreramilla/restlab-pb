import styled from 'styled-components';

const StyledWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem;
  font-size: ${(props) => props.theme.font.size.sm};

  .probe-intro,
  .probe-hint {
    color: ${(props) => props.theme.colors.text.muted};
  }

  .probe {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    padding-top: 0.75rem;
    border-top: 1px solid ${(props) => props.theme.border.subtle};
  }

  .probe-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .probe-title {
    font-weight: 600;
  }

  .probe-result {
    &[data-verdict='finding'] {
      color: ${(props) => props.theme.colors.text.danger};
    }
    &[data-verdict='refused'] {
      color: ${(props) => props.theme.colors.text.green};
    }
  }

  .probe-link {
    padding: 0;
    border: none;
    background: none;
    font: inherit;
    color: ${(props) => props.theme.textLink};
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;
    text-align: left;

    &:disabled {
      cursor: default;
      opacity: 0.6;
    }
  }
`;

export default StyledWrapper;
