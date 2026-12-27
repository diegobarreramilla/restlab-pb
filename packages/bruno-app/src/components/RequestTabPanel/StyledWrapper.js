import styled from 'styled-components';

const StyledWrapper = styled.div`
  &.dragging {
    cursor: col-resize;

    &.vertical-layout {
      cursor: row-resize;
    }
  }

  .request-pane {
    flex-shrink: 0;
  }

  .response-pane {
    min-width: 0;
  }

  .main {
    border-top: 1px solid var(--t-border-border0);
  }

  .request-pane {
    padding: 8px 0 1rem;
  }

  /* What comes back lies in a well of its own, so what is sent and what is received never look alike. */
  .response-pane {
    padding: 8px 0 1rem;
    background: var(--well);

    div.CodeMirror,
    .CodeMirror .CodeMirror-gutters {
      background: transparent !important;
    }
  }

  &.request-collapsed .query-url-wrapper,
  &.response-collapsed .query-url-wrapper {
    padding-bottom: 0;
  }

  &.request-collapsed .main,
  &.response-collapsed .main {
    padding-bottom: 0;
  }

  &.request-collapsed .response-pane,
  &.response-collapsed .request-pane {
    padding-top: 1rem;
  }

  div.dragbar-wrapper {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 11px;
    min-width: 11px;
    /* Over the empty edge of the request: over the response it would take its clicks. */
    margin: 0 1px 0 -12px;
    padding: 0;
    cursor: col-resize;
    background: transparent;
    position: relative;
    z-index: 2;

    div.dragbar-handle {
      display: flex;
      height: 100%;
      width: 1px;
      margin-left: auto;
      border-left: solid 1px ${(props) => props.theme.requestTabPanel.dragbar.border};
      pointer-events: none;
    }

    &:hover div.dragbar-handle {
      border-left: solid 1px ${(props) => props.theme.requestTabPanel.dragbar.activeBorder};
    }

  }

  &.vertical-layout {
    .request-pane {
      padding-bottom: 0.5rem;

    }

    .response-pane {
      padding-top: 0.5rem;
    }
    &.request-collapsed .response-pane {
      padding-top: 0;
    }

    &.response-collapsed .request-pane {
      padding-bottom: 0;
    }

    div.dragbar-wrapper {
      width: 100%;
      height: 11px;
      margin: -12px 0 1px;
      cursor: row-resize;
      padding: 0;
      position: relative;

      align-items: flex-end;

      div.dragbar-handle {
        margin-left: 0;
        width: 100%;
        height: 1px;
        border-left: none;
        border-top: solid 1px ${(props) => props.theme.requestTabPanel.dragbar.border};
        pointer-events: none;
      }

      &:hover div.dragbar-handle {
        border-left: none;
        border-top: solid 1px ${(props) => props.theme.requestTabPanel.dragbar.activeBorder};
      }

    }
  }

  div.graphql-docs-explorer-container {
    background: ${(props) => props.theme.requestTabPanel.graphqlDocsExplorer.bg};
    color: ${(props) => props.theme.requestTabPanel.graphqlDocsExplorer.color};
    outline: none;
    box-shadow: rgb(0 0 0 / 15%) 0px 0px 8px;
    position: absolute;
    right: 0px;
    z-index: 2000;
    width: 350px;
    height: 100%;

    .doc-explorer-contents,
    .doc-explorer,
    .search-box > input,
    .search-box-clear {
      background-color: ${(props) => props.theme.requestTabPanel.graphqlDocsExplorer.bg};
      color: ${(props) => props.theme.requestTabPanel.graphqlDocsExplorer.color};
    }

    div.doc-explorer-title {
      text-align: left;
    }

    div.doc-explorer-rhs {
      display: flex;
    }

    // GraphQL docs color overrides
    .doc-explorer-back {
      color: ${(props) => props.theme.textLink};

      &:before {
        border-left-color: ${(props) => props.theme.textLink};
        border-top-color: ${(props) => props.theme.textLink};
      }
    }

    .doc-explorer-contents {
      border-top-color: ${(props) => props.theme.border.border2};
    }

    .doc-type-description code,
    .doc-category code {
      color: ${(props) => props.theme.codemirror.tokens.keyword};
      background-color: ${(props) => props.theme.background.surface0};
      border-color: ${(props) => props.theme.border.border1};
    }

    .doc-category-title {
      border-bottom-color: ${(props) => props.theme.border.border1};
      color: ${(props) => props.theme.colors.text.muted};
    }

    .doc-category-item {
      color: ${(props) => props.theme.colors.text.subtext2};
    }

    .keyword {
      color: ${(props) => props.theme.codemirror.tokens.property};
    }

    .type-name {
      color: ${(props) => props.theme.codemirror.tokens.atom};
    }

    .field-name {
      color: ${(props) => props.theme.codemirror.tokens.property};
    }

    .field-short-description {
      color: ${(props) => props.theme.colors.text.muted};
    }

    .enum-value {
      color: ${(props) => props.theme.textLink};
    }

    .arg-name {
      color: ${(props) => props.theme.colors.text.purple};
    }

    .arg-default-value {
      color: ${(props) => props.theme.colors.text.green};
    }

    .doc-deprecation {
      background: ${(props) => props.theme.status.warning.background};
      box-shadow: inset 0 0 1px ${(props) => props.theme.status.warning.border};
      color: ${(props) => props.theme.colors.text.muted};

      &:before {
        color: ${(props) => props.theme.status.warning.text};
      }
    }

    .show-btn {
      border-color: ${(props) => props.theme.border.border2};
      background: ${(props) => props.theme.background.surface0};
      color: ${(props) => props.theme.text};
    }

    .search-box {
      border-bottom-color: ${(props) => props.theme.border.border1};
    }

    .search-box-clear {
      background-color: ${(props) => props.theme.overlay.overlay1};
      color: ${(props) => props.theme.colors.text.white};

      &:hover {
        background-color: ${(props) => props.theme.overlay.overlay2};
      }
    }
  }
`;

export default StyledWrapper;
