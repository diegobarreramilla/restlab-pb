import styled from 'styled-components';

const StyledWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  width: 100%;
  min-height: 0;
  overflow: auto;
  padding-bottom: 1rem;
  font-size: ${(props) => props.theme.font.size.sm};

  .compare-pickers {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    color: ${(props) => props.theme.colors.text.muted};
  }

  select {
    padding: 0.2rem 0.4rem;
    color: ${(props) => props.theme.text};
    background-color: ${(props) => props.theme.background.base};
    border: 1px solid ${(props) => props.theme.border.border1};
    border-radius: ${(props) => props.theme.border.radius.sm};
    font: inherit;
    outline: none;
  }

  .compare-empty {
    color: ${(props) => props.theme.colors.text.muted};
  }
`;

export default StyledWrapper;
