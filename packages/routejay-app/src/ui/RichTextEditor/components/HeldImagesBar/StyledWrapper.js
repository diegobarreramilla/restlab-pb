import styled from 'styled-components';

const StyledWrapper = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  flex-shrink: 0;
  padding-bottom: 0.75rem;
  color: ${(props) => props.theme.colors.text.muted};
  font-size: ${(props) => props.theme.font.size.sm};

  button {
    padding: 0;
    border: none;
    background: none;
    font: inherit;
    color: ${(props) => props.theme.textLink};
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;
  }
`;

export default StyledWrapper;
