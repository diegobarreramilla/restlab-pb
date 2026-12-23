import styled from 'styled-components';

const StyledWrapper = styled.div`
  color: ${(props) => props.theme.text};

  .updates-section-title {
    text-transform: uppercase;
    font-size: ${(props) => props.theme.font.size.sm};
    letter-spacing: 0.05em;
    color: ${(props) => props.theme.colors.text.muted};
    margin-bottom: 0.75rem;
  }

  .updates-description {
    color: ${(props) => props.theme.colors.text.muted};
    line-height: 1.45;
  }

  .updates-status {
    margin: 0.75rem 0 1rem;
  }

  .updates-error {
    color: ${(props) => props.theme.colors.text.danger};
  }

  .updates-current {
    border: 1px solid ${(props) => props.theme.border.border1};
    border-radius: ${(props) => props.theme.border.radius.md};
    padding: 0.75rem 1rem;
    margin-top: 1rem;
    line-height: 1.45;

    &.mandatory {
      border-color: ${(props) => props.theme.colors.text.danger};
    }
  }

  .updates-must-update {
    border: 1px solid ${(props) => props.theme.colors.text.danger};
    border-radius: ${(props) => props.theme.border.radius.md};
    padding: 0.75rem 1rem;
    margin-bottom: 1rem;
    line-height: 1.45;
  }

  .updates-release {
    border: 1px solid ${(props) => props.theme.border.border1};
    border-radius: ${(props) => props.theme.border.radius.md};
    margin-bottom: 1rem;
    overflow: hidden;
  }

  .updates-release-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.75rem 1rem;
    background: ${(props) => props.theme.background.surface0};
    border-bottom: 1px solid ${(props) => props.theme.border.border1};
  }

  .updates-release-title {
    font-size: ${(props) => props.theme.font.size.md};
    font-weight: 600;
  }

  .updates-release-date {
    color: ${(props) => props.theme.colors.text.muted};
    margin-left: 0.5rem;
    font-weight: 400;
  }

  .updates-security {
    color: ${(props) => props.theme.colors.text.danger};
    font-size: ${(props) => props.theme.font.size.sm};
    font-weight: 600;
    margin-left: 0.5rem;
  }

  .updates-release-notes {
    padding: 0.75rem 1rem;
    max-height: 20rem;
    overflow: auto;
  }
`;

export default StyledWrapper;
