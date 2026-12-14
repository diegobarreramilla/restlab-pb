import styled from 'styled-components';

const StyledWrapper = styled.div`
  max-width: 640px;

  .appearance-row {
    display: grid;
    grid-template-columns: 160px minmax(0, 1fr) 56px;
    align-items: center;
    gap: 12px;
  }

  .appearance-label {
    color: ${(props) => props.theme.text};
  }

  .appearance-value {
    font-size: ${(props) => props.theme.font.size.sm};
    color: ${(props) => props.theme.colors.text.muted};
    text-align: right;
  }

  input[type='range'] {
    accent-color: ${(props) => props.theme.accents.primary};
  }
`;

export default StyledWrapper;
