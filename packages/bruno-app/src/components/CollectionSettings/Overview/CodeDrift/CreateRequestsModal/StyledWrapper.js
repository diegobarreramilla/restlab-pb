import styled from 'styled-components';

const StyledWrapper = styled.div`
  font-size: ${(props) => props.theme.font.size.sm};

  .hint {
    color: ${(props) => props.theme.colors.text.muted};
  }

  .unsure {
    color: ${(props) => props.theme.colors.text.warning};
  }

  .request-list {
    max-height: 45vh;
    overflow-y: auto;
  }

  .request-row {
    padding: 0.125rem 0;
  }

  .request-path,
  .request-location {
    font-family: var(--ui-mono);
    overflow-wrap: anywhere;
  }
`;

export default StyledWrapper;
