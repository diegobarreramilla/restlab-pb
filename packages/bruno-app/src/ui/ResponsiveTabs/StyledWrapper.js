import styled from 'styled-components';

const StyledWrapper = styled.div`
  &.tabs {
    overflow: hidden;
    min-width: 0;

    > div:first-child {
      overflow: hidden;
      min-width: 0;
      flex-shrink: 1;
    }

    .more-tabs {
      color: ${(props) => props.theme.colors.text.subtext0} !important;
      border-bottom: solid 1px transparent;

      &:hover {
        color: ${(props) => props.theme.tabs.active.color} !important;
      }
    }

    .tab {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      padding: 6px 0px;
      border: none;
      border-bottom: solid 1px transparent;
      margin-right: ${(props) => props.theme.tabs.marginRight};
      color: ${(props) => props.theme.colors.text.subtext0};
      cursor: pointer;
      white-space: nowrap;
      vertical-align: middle;
      flex-shrink: 0;
      font-size: ${(props) => props.theme.font.size.sm};

      &:focus,
      &:active,
      &:target {
        outline: none;
      }

      &:focus-visible {
        outline: 1px solid var(--t-brand) !important;
        outline-offset: 2px;
      }

      &:hover {
        color: ${(props) => props.theme.tabs.active.color} !important;
      }

      &.active {
        font-weight: ${(props) => props.theme.tabs.active.fontWeight} !important;
        color: ${(props) => props.theme.tabs.active.color} !important;
        border-bottom: solid 1px ${(props) => props.theme.tabs.active.color} !important;
      }

      .content-indicator {
        color: ${(props) => props.theme.text};
      }

      .tab-count,
      sup {
        font-family: var(--ui-mono);
        font-size: 11px;
        font-weight: 400;
        line-height: 1;
        vertical-align: baseline;
        top: 0;
        margin-left: 2px;
        color: ${(props) => props.theme.tabs.active.color};
      }
    }
  }
`;

export default StyledWrapper;
