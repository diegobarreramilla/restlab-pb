import styled from 'styled-components';

const Wrapper = styled.div`
  position: relative;
  height: 46px;
  display: flex;
  align-items: center;
  background: ${(props) => props.theme.sidebar.bg};
  -webkit-app-region: drag;
  user-select: none;

  .titlebar-content {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    height: 100%;
    padding: 0 12px;
    padding-left: 70px; /* Space for macOS window controls */
    transition: padding-left 0.15s ease;
  }

  /* When in full screen, no traffic lights so reduce padding */
  &.fullscreen .titlebar-content {
    padding-left: 6px;
  }

  /* Remove drag region from interactive elements */
  .workspace-name-container,
  .dropdown-item,
  .home-button,
  .dropdown,
  button {
    -webkit-app-region: no-drag;
  }

  /* Left section */
  .titlebar-left {
    display: flex;
    align-items: center;
    flex-shrink: 0;
    margin-left: 10px;
    -webkit-app-region: no-drag;
  }

  /* When in full screen, no traffic lights so remove margin-left */
  &.fullscreen .titlebar-left {
    margin-left: 0px;
  }

  /* Workspace Name Dropdown Trigger */
  .workspace-name-container {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.15s ease;

    &:hover {
      background: ${(props) => props.theme.sidebar.collection.item.hoverBg};
    }

    .workspace-name {
      font-size: var(--t-font-size-base);
      font-weight: 500;
      color: ${(props) => props.theme.sidebar.color};
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 180px;
    }

    .chevron-icon {
      flex-shrink: 0;
      color: ${(props) => props.theme.sidebar.muted};
      transition: transform 0.2s ease;
    }
  }

  /* The middle is for finding: «Go to…» reaches every request, module and command. With the sidebar hidden the
     modules stand here too, and scroll rather than hide the buttons on the right. */
  .titlebar-center {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: 1 1 auto;
    gap: 14px;
    min-width: 0;
    height: 100%;
    padding: 0 20px;

    &.modules {
      justify-content: flex-start;

      nav {
        flex: 0 1 auto;
        min-width: 0;
        overflow-x: auto;
        scrollbar-width: none;
      }
    }
  }

  .go-to {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex: 0 1 420px;
    min-width: 96px;
    height: 30px;
    padding: 0 6px 0 12px;
    border: 1px solid var(--t-border-border1);
    border-radius: 8px;
    background: ${(props) => props.theme.bg};
    font-size: var(--t-font-size-sm);
    color: var(--t-colors-text-muted);
    white-space: nowrap;
    cursor: pointer;

    &:hover {
      border-color: var(--t-border-border2);
      color: var(--t-text);
    }

    &:focus-visible {
      outline: 2px solid var(--t-brand);
      outline-offset: 1px;
    }
  }

  .modules .go-to {
    flex: 0 0 auto;
    margin-left: auto;
    gap: 12px;
  }

  /* The wordmark doubles as the Home button. */
  .wordmark {
    display: inline-flex;
    align-items: center;
    height: 26px;
    margin-right: 8px;
    padding: 0 6px;
    border: none;
    border-radius: 4px;
    background: transparent;
    color: var(--t-text);
    cursor: pointer;

    &:focus-visible {
      outline: 1px solid var(--t-brand);
      outline-offset: 1px;
    }
  }

  /* «Appearance»: a word in place of an icon. */
  .titlebar-text-button {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    height: 24px;
    margin-left: 6px;
    padding: 0 9px;
    border: 0;
    border-radius: 5px;
    background: transparent;
    font-size: var(--t-font-size-sm);
    color: var(--t-colors-text-muted);
    white-space: nowrap;
    cursor: pointer;

    &:hover {
      color: var(--t-text);
    }

    &:focus-visible {
      outline: 1px solid var(--t-brand);
      outline-offset: 1px;
    }
  }

  .titlebar-shortcut {
    padding: 1px 5px;
    border-radius: 3px;
    background: ${(props) => props.theme.dropdown.hoverBg};
    font-size: var(--t-font-size-xs);
    color: var(--t-colors-text-muted);
  }

  /* A narrow window keeps the words and drops the shortcut. */
  @media (max-width: 1100px) {
    .titlebar-shortcut {
      display: none;
    }
  }

  /* Right section: kept above anything that could reach it, so the window controls and the status notices
     can always be clicked. */
  .titlebar-right {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    flex-shrink: 0;
    -webkit-app-region: no-drag;
  }

  /* App action buttons container */
  .titlebar-actions {
    display: flex;
    align-items: center;
  }

  /* Workspace Dropdown Styles */
  .workspace-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 10px !important;
    margin: 0 !important;

    &.active {
      .check-icon {
        opacity: 1;
      }
    }

    &:hover {
      .pin-btn:not(.pinned) {
        opacity: 1;
      }
    }

    .workspace-name {
      flex: 1;
      min-width: 0;
      font-size: var(--t-font-size-base);
      font-weight: 400;
      color: ${(props) => props.theme.dropdown.color};
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .workspace-actions {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-left: 8px;
      flex-shrink: 0;
      pointer-events: none;

      > * {
        pointer-events: auto;
      }
    }

    .check-icon {
      color: ${(props) => props.theme.workspace?.accent || props.theme.colors?.text?.yellow};
      flex-shrink: 0;
    }

    .pin-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      padding: 0;
      border: none;
      background: transparent;
      border-radius: 4px;
      cursor: pointer;
      color: ${(props) => props.theme.dropdown.mutedText};
      transition: background 0.15s ease, color 0.15s ease, opacity 0.15s ease;
      opacity: 0;

      &.pinned {
        opacity: 1;
      }

      &:hover {
        background: ${(props) => props.theme.dropdown.hoverBg};
        color: ${(props) => props.theme.dropdown.mutedText};
      }
    }
  }

  /* Adjust for non-macOS platforms */
  &:not(.os-mac) .titlebar-content {
    padding-left: 12px;
  }

  /* Windows-specific styles */
  &.os-windows .titlebar-content {
    padding-right: 0px;
    padding-left: 0px;
  }

  &.os-windows .titlebar-left {
    margin-left: 6px;
  }

  &.os-linux .titlebar-content {
    padding-right: 0px;
    padding-left: 0px;
  }

  &.os-linux .titlebar-left {
    margin-left: 6px;
  }

  .app-menu {
    margin-left: 8px;
  }

  /* Custom window control buttons for Windows - always interactive, above modal overlay */
  .window-controls {
    display: flex;
    align-items: stretch;
    height: 46px;
    margin-left: 8px;
    position: relative;
    z-index: 1000;
  }

  .window-control-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 46px;
    height: 100%;
    border: none;
    background: transparent;
    color: ${(props) => props.theme.text};
    cursor: pointer;
    transition: background-color 0.1s ease;
    -webkit-app-region: no-drag;

    &:hover {
      background: ${(props) => props.theme.sidebar.collection.item.hoverBg};
    }

    &:active {
      background: ${(props) => props.theme.sidebar.collection.item.hoverBg};
    }

    &.close:hover {
      background: #e81123;
      color: white;
    }
  }
`;

export default Wrapper;
