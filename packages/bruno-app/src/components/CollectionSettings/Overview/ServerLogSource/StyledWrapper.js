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

  .source-setup {
    flex-wrap: wrap;
    gap: 0 0.5rem;
  }

  .source-setup-action {
    color: ${(props) => props.theme.textLink};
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
`;

export default StyledWrapper;
