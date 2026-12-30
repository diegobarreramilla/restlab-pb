import { createGlobalStyle, css } from 'styled-components';

// Plain CSS that reads the theme through `var(--t-…)` (see themes/css-variables), so it is built once.
export const globalCss = css`

  body {
    font-size: var(--t-font-size-base);
  }

  .CodeMirror-gutters {
    background-color: var(--t-codemirror-gutter-bg) !important;
    border-right: solid 1px var(--t-codemirror-border);
  }

  .text-link {
    color: var(--t-textLink);
  }
  .text-muted {
    color: var(--t-colors-text-muted);
  }

  .tooltip-mod {
    background-color: var(--t-infoTip-bg) !important;
    color: var(--t-text) !important;
    border: 1px solid var(--t-infoTip-border) !important;
    box-shadow: var(--t-infoTip-boxShadow) !important;
    font-size: var(--t-font-size-xs) !important;
    padding: 4px 8px !important;
    border-radius: 4px !important;
    opacity: 1 !important;
    z-index: 9999 !important;
    max-width: 100%;
  }

  .btn {
    text-align: center;
    white-space: nowrap;
    outline: none;
    box-shadow: none;
    border-radius: 3px;
  }

  .btn-sm {
    padding: .215rem .6rem .215rem .6rem;
  }

  .btn-xs {
    padding: .2rem .4rem .2rem .4rem;
  }

  .btn-md {
    padding: .4rem 1.1rem;
    line-height: 1.47;
  }

  .btn-default {
    &:active,
    &:hover,
    &:focus {
      outline: none;
      box-shadow: none;
    }
  }

  .btn-close {
    color: var(--t-button-close-color);
    background: var(--t-button-close-bg);
    border: solid 1px var(--t-button-close-border);

    &.btn-border {
      border: solid 1px #696969;
    }

    &:hover,
    &:focus {
      outline: none;
      box-shadow: none;
      border: solid 1px #696969;
    }
  }

  .btn-danger {
    color: var(--t-button-danger-color);
    background: var(--t-button-danger-bg);
    border: solid 1px var(--t-button-danger-border);

    &:hover,
    &:focus {
      outline: none;
      box-shadow: none;
    }
  }

  .btn-secondary {
    color: var(--t-button-secondary-color);
    background: var(--t-button-secondary-bg);
    border: solid 1px var(--t-button-secondary-border);

    .btn-icon {
      color: #3f3f3f;
    }

    &:hover,
    &:focus {
      border-color: var(--t-button-secondary-hoverBorder);
      outline: none;
      box-shadow: none;
    }

    &:disabled {
      color: var(--t-button-disabled-color);
      background: var(--t-button-disabled-bg);
      border: solid 1px var(--t-button-disabled-border);
      cursor: not-allowed;
    }

    &:disabled.btn-icon {
      color: #545454;
    }
  }

  input::placeholder {
    color: var(--t-input-placeholder-color);
    opacity:  var(--t-input-placeholder-opacity);
  }

  @keyframes fade-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @keyframes fade-out {
    from {
     opacity: 1;
    }
    to {
      opacity: 0;
    }
  }

  @keyframes fade-and-slide-in-from-top {
    from {
      opacity: 0;
      -webkit-transform: translateY(-30px);
              transform: translateY(-30px);
    }
    to {
      opacity: 1;
      -webkit-transform: none;
              transform: none;
    }
  }

  @keyframes fade-and-slide-out-from-top {
    from {
      opacity: 1;
      -webkit-transform: none;
              transform: none;
    }
    to {
      opacity: 2;
      -webkit-transform: translateY(-30px);
              transform: translateY(-30px);
    }
  }

  @keyframes rotateClockwise {
    0% {
      transform: scaleY(-1) rotate(0deg);
    }
    100% {
      transform: scaleY(-1) rotate(360deg);
    }
  }

  @keyframes rotateCounterClockwise {
    0% {
      transform: scaleY(-1) rotate(360deg);
    }
    100% {
      transform: scaleY(-1) rotate(0deg);
    }
  }

  body.dnd-blocked-cursor,
  body.dnd-blocked-cursor * {
    cursor: not-allowed !important;
  }

  /* Set by useResizableColumns while a column divider is being dragged */
  body.column-resize-cursor,
  body.column-resize-cursor * {
    cursor: col-resize !important;
  }

  .collection-header-dropdown-label {
    max-width: 124px;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  // scrollbar styling
  // the below media query targets non-touch devices
  @media not all and (pointer: coarse) {
    * {
      scrollbar-color: var(--t-scrollbar-color) transparent;
    }

    *::-webkit-scrollbar {
      width: 5px;
    }

    *::-webkit-scrollbar-track {
      background: transparent;
      border-radius: 5px;
    }

    *::-webkit-scrollbar-thumb {
      background-color: var(--t-scrollbar-color);
      border-radius: 14px;
      border: 3px solid var(--t-scrollbar-color);
    }
  }

  // Utility class for scrollbars that are hidden by default and shown on hover.
  // scrollbar-width/color: auto is required so macOS Chromium uses
  // ::-webkit-scrollbar instead of standard overlay rendering, which
  // auto-hides regardless of CSS.
  .scrollbar-hover {
    scrollbar-width: auto !important;
    scrollbar-color: auto;

    &::-webkit-scrollbar {
      width: 5px;
    }

    &::-webkit-scrollbar-track {
      background: transparent;
      border-radius: 5px;
    }

    &::-webkit-scrollbar-thumb {
      background-color: transparent;
      border-radius: 14px;
      border: 3px solid transparent;
      transition: background-color 0.2s ease;
    }

    &:hover {
      &::-webkit-scrollbar-thumb {
        background-color: var(--t-scrollbar-color);
      }
    }

    &::-webkit-scrollbar-thumb:hover {
      background-color: var(--t-scrollbar-color);
      opacity: 0.8;
    }
  }


  // codemirror
  .CodeMirror {
    .cm-variable-valid {
      color: var(--t-codemirror-variable-valid);
    }
    .cm-variable-invalid {
      color: var(--t-codemirror-variable-invalid);
    }
    .cm-variable-prompt {
      color: var(--t-codemirror-variable-prompt);
    }
    .cm-search-line-highlight {
      background: var(--t-codemirror-searchLineHighlightCurrent);
    }
    .cm-search-match {
      background: color-mix(in srgb, var(--t-codemirror-searchMatch) 25%, transparent);
    }
    .cm-search-current {
      background: color-mix(in srgb, var(--t-codemirror-searchMatchActive) 40%, transparent);
    }
  }
  .CodeMirror-routejayVarInfo {
    color: var(--t-text);
    background: var(--t-dropdown-bg);
    box-shadow: var(--t-dropdown-shadow);
    border-radius: var(--t-border-radius-base);
    border: 1px solid var(--t-dropdown-border);
    box-sizing: border-box;
    font-size: var(--t-font-size-base);
    line-height: 1.25rem;
    margin: 0;
    width: max-content;
    min-width: 18.1875rem;
    max-width: min(40rem, calc(100vw - 1.875rem));
    opacity: 0;
    overflow: visible;
    padding: 0.5rem;
    position: fixed;
    transition: opacity 0.15s;
    // Body-mounted variable popups must sit above modals (20), below autocomplete (50).
    z-index: 30;
  }

  // Autocomplete hints dropdown container
  .CodeMirror-hints {
    z-index: 50 !important;
    background: var(--t-dropdown-bg);
    border: 1px solid var(--t-dropdown-border);
    box-shadow: var(--t-dropdown-shadow);
    border-radius: var(--t-border-radius-base);
    padding: 0.25rem;
    font-size: var(--t-font-size-sm);
    font-family: inherit;
  }

  .CodeMirror-hints:has(.CodeMirror-hint-variable) {
    width: 300px;
  }

  // Individual hint items
  .CodeMirror-hint {
    color: var(--t-dropdown-color);
    border-radius: var(--t-border-radius-base);
    line-height: 1.5rem;
    font-size: var(--t-font-size-sm);
    cursor: pointer;
  }

  .CodeMirror-hint:not(.CodeMirror-hint-active):hover {
    background: var(--t-dropdown-hoverBg);
  }

  .CodeMirror-hints:has(.CodeMirror-hint-route) {
    width: 460px;
    max-width: calc(100vw - 2rem);
  }

  .CodeMirror-hint-route {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    min-width: 0;
    font-size: var(--t-font-size-sm);
  }

  .CodeMirror-hint-route-method {
    flex: 0 0 3.25rem;
    font-size: var(--t-font-size-xs);
    font-weight: 600;
    color: var(--t-dropdown-mutedText);
  }

  .CodeMirror-hint-route-method[data-method='GET'] { color: var(--t-request-methods-get); }
  .CodeMirror-hint-route-method[data-method='POST'] { color: var(--t-request-methods-post); }
  .CodeMirror-hint-route-method[data-method='PUT'] { color: var(--t-request-methods-put); }
  .CodeMirror-hint-route-method[data-method='PATCH'] { color: var(--t-request-methods-patch); }
  .CodeMirror-hint-route-method[data-method='DELETE'] { color: var(--t-request-methods-delete); }

  .CodeMirror-hint-route-path {
    flex-shrink: 0;
    max-width: 60%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--ui-mono);
  }

  .CodeMirror-hint-route-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: right;
    color: var(--t-dropdown-mutedText);
  }

  .CodeMirror-hint-route-lookup {
    color: var(--t-dropdown-mutedText);
  }

  .CodeMirror-hint-route + .CodeMirror-hint-route-lookup {
    margin-top: 2px;
    padding-top: 5px;
    border-top: 1px solid var(--t-dropdown-separator);
  }

  .CodeMirror-hint-variable {
    display: flex;
    align-items: center;
    min-width: 0;
    overflow: hidden;
    font-size: var(--t-font-size-xs);
    font-weight: 500;
  }

  .CodeMirror-hint-variable-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    margin-right: 10px;
    padding: 2px;
    border-radius: 2px;
    color: var(--t-dropdown-mutedText);
    background: color-mix(in srgb, var(--t-dropdown-mutedText) 14%, transparent);
  }

  .CodeMirror-hint-variable-icon svg {
    width: 0.75rem;
    height: 0.75rem;
    display: block;
  }

  .CodeMirror-hint-variable-icon[data-scope='request'] {
    color: var(--t-colors-text-purple);
    background: color-mix(in srgb, var(--t-colors-text-purple) 14%, transparent);
  }

  .CodeMirror-hint-variable-icon[data-scope='folder'] {
    color: var(--t-colors-text-yellow);
    background: color-mix(in srgb, var(--t-colors-text-yellow) 14%, transparent);
  }

  .CodeMirror-hint-variable-icon[data-scope='collection'] {
    color: var(--t-colors-text-subtext1);
    background: color-mix(in srgb, var(--t-colors-text-subtext1) 14%, transparent);
  }

  .CodeMirror-hint-variable-icon[data-scope='environment'] {
    color: var(--t-colors-text-green);
    background: color-mix(in srgb, var(--t-colors-text-green) 14%, transparent);
  }

  .CodeMirror-hint-variable-icon[data-scope='global'] {
    color: var(--t-textLink);
    background: color-mix(in srgb, var(--t-textLink) 14%, transparent);
  }


  .CodeMirror-hint-variable-icon[data-scope='dynamic'] {
    color: var(--t-request-gql);
    background: color-mix(in srgb, var(--t-request-gql) 14%, transparent);
  }

  .CodeMirror-hint-variable-icon[data-scope='runtime'] {
    color: var(--t-request-methods-options);
    background: color-mix(in srgb, var(--t-request-methods-options) 14%, transparent);
  }

  .CodeMirror-hint-variable-icon[data-scope='process.env'] {
    color: var(--t-request-grpc);
    background: color-mix(in srgb, var(--t-request-grpc) 14%, transparent);
  }

  .CodeMirror-hint-variable-icon[data-scope='oauth2'] {
    color: var(--t-request-ws);
    background: color-mix(in srgb, var(--t-request-ws) 14%, transparent);
  }

  .CodeMirror-hint-variable-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .CodeMirror-routejayVarInfo :first-child {
    margin-top: 0;
  }

  .CodeMirror-routejayVarInfo :last-child {
    margin-bottom: 0;
  }

  .CodeMirror-routejayVarInfo p {
    margin: 1em 0;
  }

  .CodeMirror-lint-tooltip {
    padding: 4px 8px;
    background-color: var(--t-infoTip-bg);
    border: 1px solid var(--t-infoTip-border);
    box-shadow: var(--t-infoTip-boxShadow);
    border-radius: var(--t-border-radius-sm);
  }

  .CodeMirror-lint-message {
    font-size: var(--t-font-size-xs);
    color: var(--t-text);
  }

  .CodeMirror-info {
    padding: 4px 8px !important;
    background-color: var(--t-infoTip-bg) !important;
    border: 1px solid var(--t-infoTip-border) !important;
    box-shadow: var(--t-infoTip-boxShadow) !important;
    border-radius: var(--t-border-radius-sm) !important;
    color: var(--t-text) !important;
    overflow-y: auto !important;
  }

  .CodeMirror-info a {
    color: var(--t-text) !important;
  }

  .CodeMirror-info .type-name-pill,
  .CodeMirror-info .info-description {
    color: var(--t-colors-text-muted) !important;
  }

  .CodeMirror-info .type-name-pill {
    padding: 2px 6px;
    border-radius: 4px;
    border-color: var(--t-border-border2);
  }

  .CodeMirror-info .info-description a {
    color: var(--t-textLink) !important;
  }

  .CodeMirror-lint-message-warning {
    color: var(--t-status-warning-text);
  }

  .CodeMirror-lint-message-error {
    color: var(--t-status-danger-text);
  }

  /* Header */
  .CodeMirror-routejayVarInfo .routejay-var-info-container {
    min-width: 17.1875rem;
    max-width: min(39rem, calc(100vw - 2.875rem));
    box-sizing: border-box;
  }

  .CodeMirror-routejayVarInfo .var-info-header {
    display: flex;
    align-items: center;
    width: 100%;
    margin-bottom: 0.375rem;
    gap: 0.375rem;
  }

  .CodeMirror-routejayVarInfo .var-name {
    font-size: var(--t-font-size-base);
    color: var(--t-dropdown-color);
    font-weight: 500;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .CodeMirror-routejayVarInfo .var-name-link {
    cursor: pointer;
    color: var(--t-textLink);
    text-decoration: none;
  }

  .CodeMirror-routejayVarInfo .var-name-link:hover {
    text-decoration: underline;
    text-underline-offset: 0.125rem;
  }

  /* Scope Badge */
  .var-scope-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.125rem 0.375rem;
    background: color-mix(in srgb, var(--t-brand) 7%, transparent);
    border: 1px solid color-mix(in srgb, var(--t-brand) 8%, transparent);
    border-radius: var(--t-border-radius-base);
    font-size: var(--t-font-size-xs);
    color: var(--t-brand);
    letter-spacing: 0.03125rem;
    flex-shrink: 0;
  }

  .var-scope-badge-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    color: currentColor;
  }

  .var-scope-badge-icon svg {
    width: 0.75rem;
    height: 0.75rem;
  }

  .routejay-var-definition-target {
    outline: 2px solid color-mix(in srgb, var(--t-brand) 35%, transparent);
    outline-offset: -2px;
  }

  /* Value Container */
  .CodeMirror-routejayVarInfo .var-value-container {
    position: relative;
    border: 1px solid var(--t-border-border2);
    border-radius: var(--t-border-radius-base);
    background: var(--t-dropdown-hoverBg);
    overflow-y: auto;
    overflow-x: hidden;
    min-width: 17.3125rem;
    max-height: 13.1875rem;
    transition: border-color 0.15s, background-color 0.15s;
  }

  .CodeMirror-routejayVarInfo .var-value-container:has(.CodeMirror-focused) {
    border-color: var(--t-input-focusBorder);
    background: var(--t-input-bg);
  }

  /* Value Display (Read-only) */
  .CodeMirror-routejayVarInfo .var-value-display {
    padding: 0.375rem 1.5rem 0.375rem 0.5rem;
    font-size: var(--t-font-size-base);
    font-family: var(--ui-font, Inter, sans-serif);
    font-weight: 400;
    overflow-wrap: break-word;
    white-space: pre-wrap;
    line-height: 1.25rem;
    color: var(--t-dropdown-color);
    min-height: 1.75rem;
    max-width: none;
  }

  /* Value Editor (CodeMirror) */
  .CodeMirror-routejayVarInfo .var-value-editor {
    width: 100%;
    min-width: 0;
    max-width: none;
    max-height: 11.125rem;
    position: relative;
  }

  .CodeMirror-routejayVarInfo .var-value-editor .CodeMirror {
    width: 100%;
    height: 100%;
    min-height: 1.75rem;
    max-height: 11.125rem;
    box-sizing: border-box;
    font-size: var(--t-font-size-base);
    font-family: var(--ui-font, Inter, sans-serif);
    font-weight: 400;
    line-height: 1.25rem;
    border: none;
    border-radius: 0;
    background: transparent;
    color: var(--t-dropdown-color);
  }

  .CodeMirror-routejayVarInfo .var-value-editor .CodeMirror-scroll {
    min-height: 1.75rem;
    max-height: 11.125rem;
    overflow-y: auto !important;
    overflow-x: hidden !important;
  }

  .CodeMirror-routejayVarInfo .var-value-editor .CodeMirror-focused {
    background: transparent;
  }

  .CodeMirror-routejayVarInfo .var-value-editor .CodeMirror-lines {
    width: 100%;
    box-sizing: border-box;
    padding: 0.375rem 3rem 0.375rem 0.5rem;
    max-width: none;
    font-family: var(--ui-font, Inter, sans-serif);
    font-weight: 400;
    line-height: 1.25rem;
    word-break: break-all;
    word-wrap: break-word;
    overflow-wrap: break-word;
  }

  .CodeMirror-routejayVarInfo .var-value-editor .CodeMirror pre {
    font-size: var(--t-font-size-base);
    font-family: var(--ui-font, Inter, sans-serif);
    font-weight: 400;
    line-height: 1.25rem;
    word-break: break-all;
    word-wrap: break-word;
    overflow-wrap: break-word;
    white-space: pre-wrap;
    color: var(--t-dropdown-color);
  }

  .CodeMirror-routejayVarInfo .var-value-editor .CodeMirror-line {
    padding: 0;
    max-width: none;
    line-height: 1.25rem;
    font-size: var(--t-font-size-base);
    font-family: var(--ui-font, Inter, sans-serif);
    font-weight: 400;
    word-break: break-all;
    word-wrap: break-word;
    overflow-wrap: break-word;
    color: var(--t-dropdown-color);
  }

  .CodeMirror-routejayVarInfo .var-value-editor .CodeMirror-sizer {
    margin-left: 0 !important;
    margin-bottom: 0 !important;
    max-width: none !important;
  }

  /* Editable value display (shows interpolated value, click to edit) */
  .CodeMirror-routejayVarInfo .var-value-editable-display {
    width: 100%;
    max-width: none;
    box-sizing: border-box;
    padding: 0.375rem 3rem 0.375rem 0.5rem;
    font-size: var(--t-font-size-base);
    font-family: var(--ui-font, Inter, sans-serif);
    font-weight: 400;
    word-break: break-all;
    word-wrap: break-word;
    overflow-wrap: break-word;
    white-space: pre-wrap;
    line-height: 1.25rem;
    color: var(--t-dropdown-color);
    min-height: 1.75rem;
    cursor: text;
    border-radius: var(--t-border-radius-base);
  }

  /* Icons Container */
  .CodeMirror-routejayVarInfo .var-icons {
    position: absolute;
    top: 0.375rem;
    right: 0.5rem;
    display: flex;
    gap: 0.25rem;
    z-index: 10;
  }

  .CodeMirror-routejayVarInfo .secret-toggle-button,
  .CodeMirror-routejayVarInfo .copy-button {
    background: transparent;
    border: none;
    cursor: pointer;
    padding: 0.125rem;
    opacity: 1;
    transition: opacity 0.2s;
    color: var(--t-dropdown-iconColor);
    opacity: 0.7;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .CodeMirror-routejayVarInfo .secret-toggle-button:hover,
  .CodeMirror-routejayVarInfo .copy-button:hover {
    opacity: 1;
  }

  .CodeMirror-routejayVarInfo .copy-success {
    color: var(--t-colors-text-green) !important;
  }

  /* Read-only Note */
  .CodeMirror-routejayVarInfo .var-readonly-note {
    font-size: var(--t-font-size-xs);
    color: var(--t-dropdown-mutedText);
    opacity: 0.6;
    margin-top: 0.25rem;
  }

  .CodeMirror-routejayVarInfo .var-warning-note {
    font-size: var(--t-font-size-sm);
    color: var(--t-colors-text-danger);
    margin-top: 0.375rem;
    line-height: 1.25rem;
  }

   /* "Add to" scope switcher (shown below the value editor for brand new variables) */
  .var-add-to-switcher {
    margin-top: 0.5rem;
    width: 19rem;
  }

  /* Toggle and Secret checkbox sit in one row. */
  .var-add-to-controls {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.25rem;
  }

  .var-add-to-toggle {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    width: auto;
    max-width: max-content;
    background: transparent;
    border: none;
    border-radius: var(--t-border-radius-base);
    padding: 0.25rem 0.375rem;
    font-size: var(--t-font-size-sm);
    color: var(--t-dropdown-color);
    cursor: pointer;
    transition: background 0.15s;
  }

  .var-add-to-toggle:hover {
    background: var(--t-dropdown-hoverBg);
  }

  .var-add-to-secret-label {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    margin-left: auto;
    font-size: var(--t-font-size-sm);
    color: var(--t-dropdown-color);
    cursor: pointer;
    user-select: none;
  }

  .var-add-to-secret-checkbox {
    margin: 0;
    cursor: pointer;
    accent-color: var(--t-primary-solid);
  }

  .var-add-to-toggle-chevron {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--t-dropdown-mutedText);
    line-height: 0;
    transition: transform 0.15s;
  }

  .var-add-to-toggle-chevron-open {
    transform: rotate(180deg);
  }

  .var-add-to-list {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
  }

  .var-add-to-option {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
    padding: 0.0625rem 0.25rem 0.0625rem 0.5rem;
    box-sizing: border-box;
    border-radius: var(--t-border-radius-base);
    margin-top: 0.125rem;
  }

  .var-add-to-option-trigger {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    width: 100%;
    height: 1.5rem;
    min-width: 0;
    box-sizing: border-box;
    background: transparent;
    border: none;
    padding: 0;
    font-size: var(--t-font-size-sm);
    color: var(--t-dropdown-color);
    text-align: left;
    cursor: pointer;
  }

  .var-add-to-option:has(.var-add-to-option-trigger:hover) {
    background: var(--t-dropdown-hoverBg);
  }

  .var-add-to-option-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 1.125rem;
    height: 1.125rem;
    border-radius: var(--t-border-radius-sm);
    font-size: 0.5rem;
    font-weight: 600;
    line-height: 1;
  }

  .var-add-to-option-icon svg {
    width: 0.75rem;
    height: 0.75rem;
  }

  .var-add-to-option-icon-request {
    color: var(--t-colors-text-purple);
    background: color-mix(in srgb, var(--t-colors-text-purple) 14%, transparent);
  }

  .var-add-to-option-icon-folder {
    color: var(--t-colors-text-yellow);
    background: color-mix(in srgb, var(--t-colors-text-yellow) 14%, transparent);
  }

  .var-add-to-option-icon-collection {
    color: var(--t-colors-text-subtext1);
    background: color-mix(in srgb, var(--t-colors-text-subtext1) 14%, transparent);
  }

  .var-add-to-option-icon-environment {
    color: var(--t-colors-text-green);
    background: color-mix(in srgb, var(--t-colors-text-green) 14%, transparent);
  }

  .var-add-to-option-icon-global {
    color: var(--t-textLink);
    background: color-mix(in srgb, var(--t-textLink) 14%, transparent);
  }

  /* Disabled row badge */
  .var-add-to-option-icon-muted {
    color: var(--t-dropdown-mutedText);
    background: color-mix(in srgb, var(--t-dropdown-mutedText) 14%, transparent);
  }

  /* Currently selected scope in the "Add to" list — matches the selected-item treatment used by
     the app's other dropdowns (see components/Dropdown, AppTitleBar/ThemeDropdown). */
  .var-add-to-option-active {
    background: color-mix(in srgb, var(--t-dropdown-selectedColor) 7%, transparent);
  }

  .var-add-to-option-active .var-add-to-option-trigger,
  .var-add-to-option-active .var-add-to-option-label {
    color: var(--t-dropdown-selectedColor);
  }

  .var-add-to-option-active:has(.var-add-to-option-trigger:hover) {
    background: color-mix(in srgb, var(--t-dropdown-selectedColor) 12%, transparent);
  }

  .var-add-to-option-label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .var-add-to-option-note {
    flex: 1;
    font-size: var(--t-font-size-xs);
    color: var(--t-dropdown-mutedText);
    line-height: 1.25rem;
    white-space: nowrap;
  }

  .var-add-to-link-button {
    flex-shrink: 0;
    margin-left: auto;
    background: transparent;
    border: none;
    padding: 0;
    font-size: var(--t-font-size-xs);
    color: var(--t-dropdown-color);
    text-decoration: underline;
    text-underline-offset: 0.125rem;
    cursor: pointer;
  }

  .var-add-to-link-button:hover {
    color: var(--t-textLink);
  }

  .var-add-to-inline-env-name-input {
    flex: 1;
    min-width: 0;
    height: 1.5rem;
    box-sizing: border-box;
    padding: 0 0.375rem;
    font-size: var(--t-font-size-xs);
    border: 1px solid var(--t-input-focusBorder);
    border-radius: var(--t-border-radius-base);
    background: var(--t-input-bg);
    color: var(--t-dropdown-color);
  }

  .var-add-to-inline-env-name-input:focus {
    outline: none;
  }

  .var-add-to-inline-create-button {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    height: 1.5rem;
    box-sizing: border-box;
    background: transparent;
    border: 1px solid var(--t-border-border2);
    border-radius: var(--t-border-radius-base);
    padding: 0 0.5rem;
    font-size: var(--t-font-size-xs);
    color: var(--t-dropdown-color);
    cursor: pointer;
  }

  .var-add-to-inline-create-button:hover {
    background: var(--t-dropdown-hoverBg);
  }

  .var-add-to-inline-create-button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  // Active/selected hint - using theme colors instead of hardcoded blue
  .CodeMirror-hint-active {
    background: var(--t-dropdown-hoverBg) !important;
    color: var(--t-dropdown-color) !important;
  }

  .hovered-link.CodeMirror-link {
    text-decoration: underline !important;
  }
  .cmd-ctrl-pressed .hovered-link.CodeMirror-link[data-url] {
    cursor: pointer;
    color: var(--t-textLink) !important;
  }
  .link-click-enabled .hovered-link.CodeMirror-link[data-url] {
    cursor: pointer;
    color: var(--t-textLink) !important;
  }

  // Native select styling
  select {
    background-color: var(--t-input-bg);
    color: var(--t-text);
    font-size: var(--t-font-size-base);
    font-weight: 400;
  }

  select option {
    background-color: var(--t-dropdown-bg);
    color: var(--t-dropdown-color);
  }

  select option:hover,
  select option:focus {
    background-color: var(--t-dropdown-hoverBg) !important;
    color: var(--t-dropdown-color) !important;
  }
`;

const GlobalStyle = createGlobalStyle`
  ${globalCss}
`;

export default GlobalStyle;
