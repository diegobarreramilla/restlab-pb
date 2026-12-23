import styled from 'styled-components';

const StyledWrapper = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 20px;
  padding: 12px 14px;
  border: 1px solid ${(props) => props.theme.workspace.border};
  border-radius: ${(props) => props.theme.border.radius.sm};
  background: ${(props) => props.theme.background.mantle};

  .coming-from-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 34px;
    height: 34px;
    border-radius: ${(props) => props.theme.border.radius.sm};
    color: ${(props) => props.theme.brand};
    background: ${(props) => props.theme.background.surface1};
  }

  .coming-from-copy {
    flex: 1;
    min-width: 0;
  }

  .coming-from-title {
    font-size: ${(props) => props.theme.font.size.sm};
    font-weight: 500;
    color: ${(props) => props.theme.text};
  }

  .coming-from-desc {
    font-size: ${(props) => props.theme.font.size.xs};
    color: ${(props) => props.theme.colors.text.muted};
  }

  .coming-from-close {
    display: flex;
    padding: 4px;
    color: ${(props) => props.theme.colors.text.muted};
    background: none;
    border: none;
    cursor: pointer;

    &:hover {
      color: ${(props) => props.theme.text};
    }
  }
`;

export default StyledWrapper;
