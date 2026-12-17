import styled from 'styled-components';

const StyledWrapper = styled.div`
  margin-top: 1rem;
  font-size: ${(props) => props.theme.font.size.sm};

  .source-summary {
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

  .source-name {
    color: ${(props) => props.theme.text};
  }

  .source-details {
    margin-top: 0.5rem;
    padding-left: 1.5rem;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .source-row {
    padding: 0.125rem 0;
    overflow-wrap: anywhere;
  }


  .source-actions {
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
