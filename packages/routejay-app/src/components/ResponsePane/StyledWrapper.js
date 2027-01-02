import styled from 'styled-components';

const StyledWrapper = styled.div`
  overflow: hidden;
  min-width: 0;

  > div:first-child {
    overflow: hidden;
    min-width: 0;
  }

  div.tabs {
    overflow: hidden;
    min-width: 0;
    max-width: 100%;

    > div:first-child {
      overflow: hidden;
      min-width: 0;
      max-width: 100%;
      flex-shrink: 0;

      /* However narrow the pane is, the tabs leave room for the actions menu and the gap before it. */
      &:not(:last-child) {
        max-width: calc(100% - 3.25rem);
      }
    }

    div.tab {
      padding: 6px 0px;
      border: none;
      border-bottom: solid 2px transparent;
      margin-right: ${(props) => props.theme.tabs.marginRight};
      color: ${(props) => props.theme.colors.text.subtext0};
      cursor: pointer;
      flex-shrink: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;

      &:focus,
      &:active,
      &:focus-within,
      &:focus-visible,
      &:target {
        outline: none !important;
        box-shadow: none !important;
      }

      &.active {
        font-weight: ${(props) => props.theme.tabs.active.fontWeight} !important;
        color: ${(props) => props.theme.tabs.active.color} !important;
        border-bottom: solid 2px ${(props) => props.theme.tabs.active.border} !important;
      }
    }
  }

  .response-pane-content {
    display: flex;
    flex-direction: column;
    flex: 1 1 0;
    min-height: 0;
    position: relative;
    padding: 0 1rem;
    margin-top: 1rem;
  }

  .response-tab-content {
    flex: 1;
    overflow-y: auto;
    min-height: 0;
  }

  .right-side-container {
    min-width: 0;
    flex-shrink: 1;
    flex-grow: 1;
  }

  /*
   * In a narrow pane the status text gives way first, down to its number. What still does not fit, the size and
   * then the time, wraps to a second line that is not shown, so nothing is ever drawn over something else.
   */
  .response-pane-status {
    min-width: 5ch;
    flex-shrink: 1;
    flex-grow: 0;
    flex-wrap: wrap;
    height: 1.5rem;
    line-height: 1.5rem;
    overflow: hidden;
    white-space: nowrap;

    > .response-status-code {
      flex: 1 1 5ch;
      min-width: 5ch;
      max-width: max-content;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }

  .response-pane-actions {
    flex-shrink: 0;
  }

  .some-tests-failed {
    color: ${(props) => props.theme.colors.text.danger} !important;
  }

  .all-tests-passed {
    color: ${(props) => props.theme.colors.text.green} !important;
  }

  .result-view-tabs {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 3px;
    border-radius: 8px;

    .button-dropdown-button {
      border: 1px solid transparent !important;
      background-color: transparent;
      border-radius: 5px;
      font-size: ${(props) => props.theme.font.size.sm};

      &:hover {
        border-color: ${(props) => props.theme.app.collection.toolbar.environmentSelector.border} !important;
      }
    }

    .tab-active .button-dropdown-button {
      border-color: ${(props) => props.theme.app.collection.toolbar.environmentSelector.border} !important;

      &:hover {
        border-color: ${(props) => props.theme.app.collection.toolbar.environmentSelector.hoverBorder} !important;
      }
    }
  }
`;

export default StyledWrapper;
