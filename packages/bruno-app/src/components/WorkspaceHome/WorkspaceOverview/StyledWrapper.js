import styled from 'styled-components';

const StyledWrapper = styled.div`
  flex: 1 1 0%;
  min-height: 0;

  .overview-layout {
    display: flex;
    height: 100%;
  }

  .overview-main {
    flex: 1 1 auto;
    min-width: 0;
    padding: 40px 44px 32px;
    overflow-y: auto;
  }

  .overview-docs {
    display: flex;
    flex: 0 0 34%;
    max-width: 520px;
    flex-direction: column;
    overflow: hidden;
    background: var(--well);
  }

  .overview-header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 20px 40px;
    margin-bottom: 44px;
  }

  h1 {
    margin: 0;
    font-size: var(--text-title);
    font-weight: 600;
    line-height: 38px;
    letter-spacing: -0.02em;
    overflow-wrap: anywhere;
  }

  .stats-row {
    display: flex;
    gap: 18px;
    margin: 4px 0 0;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .quick-request-section {
    max-width: 300px;

    p {
      margin: 10px 0 0;
      font-size: ${(props) => props.theme.font.size.sm};
      line-height: 1.5;
      color: ${(props) => props.theme.colors.text.muted};
    }
  }

  .collections-title {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px 24px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--t-border-border1);
  }

  h2 {
    margin: 0;
    font-size: var(--t-font-size-md);
    font-weight: 600;
  }

  .quick-actions-buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 20px;

    button {
      color: ${(props) => props.theme.colors.text.muted};

      &:hover {
        color: ${(props) => props.theme.text};
        text-decoration: underline;
        text-underline-offset: 4px;
      }

      &:focus-visible {
        outline: 2px solid var(--t-brand);
        outline-offset: 3px;
        border-radius: 3px;
      }
    }
  }

  @media (max-width: 1100px) {
    .overview-main {
      padding: 28px 24px;
    }
  }
`;

export default StyledWrapper;
