import styled from 'styled-components';
import { rgba } from 'polished';

const StyledWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;

  .compare-note {
    color: ${(props) => props.theme.colors.text.muted};
  }

  .compare-section-title {
    margin-bottom: 0.25rem;
    font-size: ${(props) => props.theme.font.size.xs};
    font-weight: 500;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .status-before {
    color: ${(props) => props.theme.colors.text.muted};
    text-decoration: line-through;
    margin-right: 0.4rem;
  }

  .header-row {
    display: flex;
    gap: 0.5rem;
    padding: 0.125rem 0;
    overflow-wrap: anywhere;
  }

  .header-change {
    flex: 0 0 4.5rem;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .header-name {
    font-weight: 500;
  }

  .header-before {
    color: ${(props) => props.theme.colors.text.muted};
    text-decoration: line-through;
  }

  .compare-body {
    margin: 0;
    overflow-x: auto;
    font-family: var(--ui-mono);
    font-size: var(--t-font-size-sm);
    line-height: 1.5;
    white-space: pre;
    border: 1px solid ${(props) => props.theme.border.subtle};
    border-radius: ${(props) => props.theme.border.radius.base};
  }

  .body-line {
    padding: 0 0.5rem;
  }

  .body-line.added {
    background: ${(props) => rgba(props.theme.colors.text.green, 0.14)};
  }

  .body-line.removed {
    background: ${(props) => rgba(props.theme.colors.text.danger, 0.14)};
  }

  .body-line.gap {
    color: ${(props) => props.theme.colors.text.muted};
    font-family: inherit;
    font-style: italic;
  }
`;

export default StyledWrapper;
