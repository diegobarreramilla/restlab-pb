import styled from 'styled-components';

const StyledWrapper = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  flex-grow: 1;
  overflow: hidden;

  &.split {
    gap: 4px;
    padding: 4px;
  }

  &.split.side-by-side {
    flex-direction: row;
  }

  .pane {
    position: relative;
    display: flex;
    flex-direction: column;
    flex: 1 1 0;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }

  &.split .pane {
    border: 1px solid var(--t-border-border1);
    border-radius: var(--t-border-radius-base);
  }

  &.split .pane.focused {
    border-color: var(--t-brand);
  }

  /* App previews are kept alive outside the panes; this box sits over the focused pane. */
  .app-preview-area {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  &.split .app-preview-area {
    inset: 5px;
  }

  &.split.side-by-side .app-preview-area.focused-second {
    left: calc(50% + 2px);
  }

  &.split.side-by-side .app-preview-area.focused-first {
    right: calc(50% + 2px);
  }

  &.split.stacked .app-preview-area.focused-second {
    top: calc(50% + 2px);
  }

  &.split.stacked .app-preview-area.focused-first {
    bottom: calc(50% + 2px);
  }
`;

export default StyledWrapper;
