import styled from 'styled-components';

const StyledWrapper = styled.div`
  .picker-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    margin-top: 0.375rem;
  }

  .picker-list {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.25rem;
    max-height: 10rem;
    overflow-y: auto;
  }

  .picker-actions,
  .picker-list {
    button {
      padding: 0;
      background: transparent;
      border: none;
      color: ${(props) => props.theme.textLink};
      font: inherit;
      text-align: left;
      cursor: pointer;

      &:hover {
        text-decoration: underline;
      }
    }
  }

  .picker-containers {
    margin-top: 0.375rem;
    overflow-wrap: anywhere;
  }

  .picker-hint {
    color: ${(props) => props.theme.colors.text.muted};
  }
`;

export default StyledWrapper;
