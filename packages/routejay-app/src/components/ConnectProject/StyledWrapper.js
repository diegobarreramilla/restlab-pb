import styled from 'styled-components';

const StyledWrapper = styled.div`
  font-size: ${(props) => props.theme.font.size.sm};

  .hint {
    color: ${(props) => props.theme.colors.text.muted};
  }

  .part-list {
    max-height: 40vh;
    overflow-y: auto;
  }

  .part-name {
    overflow-wrap: anywhere;
  }
`;

export default StyledWrapper;
