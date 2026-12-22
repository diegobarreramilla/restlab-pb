import styled from 'styled-components';

// Same type as the offline notice beside it: small capitals for the label, plain text for the detail. The
// status hues are blended with the theme's text color so they keep their contrast on the title bar.
const StyledWrapper = styled.button`
  display: flex;
  align-items: baseline;
  margin-right: 8px;
  padding: 4px 6px;
  border: none;
  border-radius: ${(props) => props.theme.border.radius.sm};
  background: transparent;
  white-space: nowrap;
  cursor: pointer;
  -webkit-app-region: no-drag;

  &:hover,
  &:focus-visible {
    background: color-mix(in srgb, ${(props) => props.theme.text} 7%, transparent);
  }

  .mcp-label {
    font-size: 10.5px;
    font-weight: 600;
    line-height: 1;
    letter-spacing: 0.14em;
    color: color-mix(in srgb, ${(props) => props.theme.text} 55%, transparent);
    transition: color 200ms ease;
  }

  &:hover .mcp-label {
    color: color-mix(in srgb, ${(props) => props.theme.text} 85%, transparent);
  }

  &[data-state='waiting'] .mcp-label {
    color: color-mix(in srgb, ${(props) => props.theme.text} 80%, transparent);
  }

  &[data-state='connected'] .mcp-label {
    color: color-mix(in srgb, ${(props) => props.theme.status.success.text} 70%, ${(props) => props.theme.text});
  }

  &[data-state='error'] .mcp-label {
    color: color-mix(in srgb, ${(props) => props.theme.status.warning.text} 70%, ${(props) => props.theme.text});
  }

  .mcp-detail {
    max-width: 140px;
    margin-left: 8px;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 11px;
    line-height: 1;
    letter-spacing: 0.01em;
    color: color-mix(in srgb, ${(props) => props.theme.text} 75%, transparent);
  }

  /* Below this the centred modules need the room; the label's colour and its tooltip still tell the state. */
  @media (max-width: 1200px) {
    .mcp-detail {
      display: none;
    }
  }
`;

export const PanelWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  width: 340px;
  padding: 0.875rem 1rem;
  color: ${(props) => props.theme.text};
  font-size: ${(props) => props.theme.font.size.sm};
  cursor: default;

  .panel-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  .panel-title {
    font-size: ${(props) => props.theme.font.size.md};
    font-weight: 600;
  }

  .panel-text {
    margin: 0;
    line-height: 1.45;
  }

  .panel-muted {
    color: ${(props) => props.theme.colors.text.muted};
  }

  .panel-state {
    margin: 0;
    padding-top: 0.625rem;
    border-top: 1px solid ${(props) => props.theme.border.border1};
    line-height: 1.45;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .panel-state[data-state='connected'] {
    color: color-mix(in srgb, ${(props) => props.theme.status.success.text} 70%, ${(props) => props.theme.text});
  }

  .panel-state[data-state='error'] {
    color: color-mix(in srgb, ${(props) => props.theme.status.warning.text} 70%, ${(props) => props.theme.text});
  }

  .panel-setup {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
  }

  .panel-link {
    align-self: flex-start;
    padding: 0;
    background: transparent;
    border: none;
    color: ${(props) => props.theme.textLink};
    font: inherit;
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }
  }
`;

export default StyledWrapper;
