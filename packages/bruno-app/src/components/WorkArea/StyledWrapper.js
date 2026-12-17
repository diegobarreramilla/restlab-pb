import styled from 'styled-components';

const StyledWrapper = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  flex-grow: 1;
  overflow: hidden;

  &.split,
  .mosaico & {
    gap: var(--pane-gap, 4px);
    padding: var(--pane-gap, 4px);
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

  &.split .pane,
  .mosaico & .pane {
    border: 1px solid var(--t-border-border1);
    border-radius: var(--pane-radius, var(--t-border-radius-base));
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

  &.split .app-preview-area,
  .mosaico & .app-preview-area {
    inset: calc(var(--pane-gap, 4px) + 1px);
  }

  &.split.side-by-side .app-preview-area.focused-second {
    left: calc(50% + var(--pane-gap, 4px) / 2);
  }

  &.split.side-by-side .app-preview-area.focused-first {
    right: calc(50% + var(--pane-gap, 4px) / 2);
  }

  &.split.stacked .app-preview-area.focused-second {
    top: calc(50% + var(--pane-gap, 4px) / 2);
  }

  &.split.stacked .app-preview-area.focused-first {
    bottom: calc(50% + var(--pane-gap, 4px) / 2);
  }
`;

export default StyledWrapper;
