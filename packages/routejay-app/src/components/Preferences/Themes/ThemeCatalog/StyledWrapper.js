import styled from 'styled-components';

const StyledWrapper = styled.div`
  .catalog-hint,
  .catalog-meta {
    font-size: ${(props) => props.theme.font.size.sm};
    color: ${(props) => props.theme.colors.text.muted};
  }

  .catalog-error {
    font-size: ${(props) => props.theme.font.size.sm};
    color: ${(props) => props.theme.colors.text.danger};
  }

  .catalog-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-width: 640px;
  }

  .catalog-entry {
    display: grid;
    grid-template-columns: 36px minmax(120px, 1fr) minmax(0, 1.5fr) auto;
    align-items: center;
    gap: 12px;
  }

  .catalog-swatch {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 24px;
    border: 2px solid;
    border-radius: ${(props) => props.theme.border.radius.sm};
    font-size: ${(props) => props.theme.font.size.xs};
  }

  .catalog-install {
    padding: 2px 10px;
    border: 1px solid ${(props) => props.theme.input.border};
    border-radius: ${(props) => props.theme.border.radius.base};

    &:hover:not(:disabled) {
      border-color: ${(props) => props.theme.accents.primary};
    }
  }
`;

export default StyledWrapper;
