import styled from 'styled-components';

const StyledWrapper = styled.div`
  margin-top: 0.5rem;

  form {
    max-width: 24rem;
  }

  .project-actions button:disabled {
    opacity: 0.5;
    cursor: default;
    text-decoration: none;
  }
`;

export default StyledWrapper;
