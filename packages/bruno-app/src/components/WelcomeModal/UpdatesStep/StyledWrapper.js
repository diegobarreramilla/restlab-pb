import styled from 'styled-components';

const StyledWrapper = styled.div`
  .updates-choice {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.75rem;
    font-size: var(--t-font-size-base);
    color: ${(props) => props.theme.text};
    cursor: pointer;
  }
`;

export default StyledWrapper;
