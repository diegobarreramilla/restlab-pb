import styled from 'styled-components';

const StyledWrapper = styled.div`
  flex: 1;
  overflow-y: auto;

  .collections-list {
    display: flex;
    flex-direction: column;
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 32px 20px;
    text-align: center;
  }

  .empty-icon {
    color: ${(props) => props.theme.colors.text.muted};
    margin-bottom: 12px;
  }

  .empty-title {
    font-size: ${(props) => props.theme.font.size.md};
    font-weight: 500;
    color: ${(props) => props.theme.text};
    margin-bottom: 6px;
  }

  .empty-description {
    font-size: ${(props) => props.theme.font.size.sm};
    color: ${(props) => props.theme.colors.text.muted};
  }

  .collection-card {
    display: flex;
    align-items: center;
    gap: 24px;
    padding: 15px 0;
    border-bottom: 1px solid var(--t-border-border0);
    cursor: pointer;

    &:hover .collection-name {
      text-decoration: underline;
      text-decoration-color: var(--t-brand);
      text-underline-offset: 4px;
    }
  }

  .collection-facts {
    display: flex;
    gap: 18px;
    flex-shrink: 0;
    font-size: ${(props) => props.theme.font.size.sm};
    color: ${(props) => props.theme.colors.text.muted};
  }

  .collection-info {
    flex: 1;
    min-width: 0;
  }

  .collection-header {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 1px;
  }

  .collection-name {
    font-size: var(--t-font-size-md);
    font-weight: 500;
    color: ${(props) => props.theme.text};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .collection-path {
    font-family: var(--ui-mono);
    font-size: ${(props) => props.theme.font.size.xs};
    color: ${(props) => props.theme.colors.text.muted};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .collection-remote {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-top: 2px;
    font-size: ${(props) => props.theme.font.size.xs};
    color: ${(props) => props.theme.colors.text.muted};
    font-family: var(--ui-mono);
    white-space: nowrap;
    overflow: hidden;

    span {
      overflow: hidden;
      text-overflow: ellipsis;
    }

    svg {
      flex-shrink: 0;
      opacity: 0.85;
    }
  }

  .collection-menu {
    flex-shrink: 0;
    color: ${(props) => props.theme.colors.text.muted};
    cursor: pointer;

    &:hover {
      color: ${(props) => props.theme.text};
    }
  }

  .collection-dropdown {
    min-width: 120px;
  }
`;

export default StyledWrapper;
