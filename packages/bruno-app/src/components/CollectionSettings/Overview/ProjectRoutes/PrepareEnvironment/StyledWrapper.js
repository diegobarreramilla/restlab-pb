import styled from 'styled-components';

const StyledWrapper = styled.div`
  font-size: ${(props) => props.theme.font.size.sm};

  .hint {
    color: ${(props) => props.theme.colors.text.muted};
  }

  .server-choice {
    padding: 0.125rem 0;
    background: transparent;
    border: none;
    color: ${(props) => props.theme.textLink};
    font-family: var(--ui-mono);
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }
  }

  .variable-list {
    max-height: 35vh;
    overflow-y: auto;
  }

  .variable-name {
    font-family: var(--ui-mono);
    overflow-wrap: anywhere;
  }
`;

export default StyledWrapper;
