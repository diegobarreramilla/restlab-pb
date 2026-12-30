import styled from 'styled-components';

const Wrapper = styled.div`
  position: relative;
  container-type: inline-size;

  &::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    height: 1px;
    background: ${(props) => props.theme.requestTabs.bottomBorder};
    z-index: 0;
  }

  /* One row: whose requests these are, the open ones, and what can be done with all of them. */
  .top-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    min-height: 44px;
    padding: 0 12px 0 8px;
  }

  .tab-bar {
    display: flex;
    align-items: center;
    flex: 1 1 0;
    order: 2;
    gap: 6px;
    min-width: 0;
    align-self: stretch;
  }

  .tab-bar.hidden {
    display: none;
  }

  /* In a narrow window the open requests go to a row of their own. */
  @container (max-width: 820px) {
    .tab-bar {
      flex-basis: 100%;
      order: 4;
      min-height: 38px;
    }
  }

  .scroll-chevrons.hidden {
    display: none;
  }

  .tabs-scroll-container {
    min-width: 0;
    align-self: stretch;
    display: flex;
    overflow-x: auto;
    overflow-y: clip;

    &::-webkit-scrollbar {
      display: none;
    }

    scrollbar-width: none;

    ul {
      margin-bottom: 0;
      overflow: visible;
    }
  }

  ul {
    padding: 0 3px;
    margin: 0;
    display: flex;
    align-items: stretch;
    position: relative;

    &::-webkit-scrollbar {
      display: none;
    }

    scrollbar-width: none;

    li {
      display: inline-flex;
      align-items: center;
      max-width: 200px;
      min-width: 80px;
      list-style: none;
      cursor: pointer;
      font-size: var(--t-font-size-base);
      position: relative;
      margin-right: 3px;
      color: ${(props) => props.theme.requestTabs.color};
      background: transparent;
      border: 1px solid transparent;
      padding: var(--density-tab-padding, 6px) 0;
      flex-shrink: 0;

      .tab-container {
        width: 100%;
        position: relative;
        overflow: hidden;
      }

      &:not(.active) {
        color: ${(props) => props.theme.colors.text.muted};
      }

      &:not(.active):hover {
        color: ${(props) => props.theme.requestTabs.color};
      }

      &:nth-last-child(1) {
        margin-right: 4px;
      }

      &.has-overflow:not(:hover) .tab-name {
        mask-image: linear-gradient(
          to right,
          ${(props) => props.theme.requestTabs.color} 0%,
          ${(props) => props.theme.requestTabs.color} calc(100% - 12px),
          transparent 100%
        );
        -webkit-mask-image: linear-gradient(
          to right,
          ${(props) => props.theme.requestTabs.color} 0%,
          ${(props) => props.theme.requestTabs.color} calc(100% - 12px),
          transparent 100%
        );
      }

      &.has-overflow:hover .tab-name {
        mask-image: linear-gradient(
          to right,
          ${(props) => props.theme.requestTabs.color} 0%,
          ${(props) => props.theme.requestTabs.color} calc(100% - 8px),
          transparent 100%
        );
        -webkit-mask-image: linear-gradient(
          to right,
          ${(props) => props.theme.requestTabs.color} 0%,
          ${(props) => props.theme.requestTabs.color} calc(100% - 8px),
          transparent 100%
        );
      }

      &.active {
        color: ${(props) => props.theme.requestTabs.color};
        box-shadow: inset 0 -2px 0 var(--t-brand);
        z-index: 1;
      }

      &.short-tab {
        width: 32px;
        min-width: 32px;
        max-width: 32px;
        padding: 5px 0;
        display: inline-flex;
        justify-content: center;
        align-items: center;
        color: ${(props) => props.theme.text};
        background-color: transparent;
        border: 1px solid transparent;
        border-radius: ${(props) => props.theme.border.radius.base};
        flex-shrink: 0;

        > div {
          padding: 3px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: ${(props) => props.theme.border.radius.sm};
          transition: background-color 0.12s ease, color 0.12s ease;
        }

        > div.home-icon-container {
          padding: 3px 7px;
        }

        &.choose-request {
          > div {
            padding: 3px 5px;
          }
        }

        svg {
          height: 20px;
          width: 20px;
        }

        &:hover {
          > div {
            background-color: ${(props) => props.theme.background.surface0};
            color: ${(props) => props.theme.text};
          }
        }
      }
    }
  }

  .special-tab-icon {
    color: ${(props) => props.theme.primary.text};
  }
`;

export default Wrapper;
