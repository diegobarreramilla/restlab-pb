import styled from 'styled-components';

const StyledWrapper = styled.div`
  font-size: ${(props) => props.theme.font.size.sm};

  .hint {
    color: ${(props) => props.theme.colors.text.muted};
  }

  .doubtful {
    color: ${(props) => props.theme.colors.text.warning};
  }

  .connection-list {
    max-height: 50vh;
    overflow-y: auto;
  }

  .connection {
    padding: 0.5rem 0;
  }

  .request-name {
    font-weight: 500;
  }

  code {
    font-family: var(--ui-mono);
    overflow-wrap: anywhere;
  }
`;

export default StyledWrapper;
