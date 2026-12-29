import styled from 'styled-components';

const Wrapper = styled.div`
  display: flex;
  width: 100%;
  height: 100%;
  flex: 1;
  background: ${(props) => props.theme.sidebar.bg};

  /* The work lies on one sheet, a step above the frame that holds the title bar, the sidebar and the status bar. */
  .sheet {
    /* The part of the sheet for what is read rather than written: the response, the documentation. */
    --well: color-mix(in srgb, ${(props) => props.theme.bg} 45%, ${(props) => props.theme.sidebar.bg});
    background: ${(props) => props.theme.bg};
    border: 1px solid var(--t-border-border0);
  }

  .mosaico & .sheet {
    margin-right: var(--pane-gap, 8px);
    border-radius: var(--pane-radius, 10px);
  }

  .mosaico & .sidebar-hidden.sheet {
    margin-left: var(--pane-gap, 8px);
  }

  &.is-dragging {
    cursor: col-resize !important;
  }

  section.main {
    display: flex;

    section.request-pane,
    section.response-pane {
      overflow: hidden;
    }
  }

  .fw-600 {
    font-weight: 500;
  }
`;

export default Wrapper;
