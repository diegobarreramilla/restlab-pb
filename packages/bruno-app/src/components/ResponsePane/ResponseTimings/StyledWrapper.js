import styled from 'styled-components';

const StyledWrapper = styled.div`
  flex-shrink: 0;
  padding: 0 0 10px;

  .timing-bar {
    display: flex;
    gap: 2px;
    height: 3px;
  }

  .timing-segment {
    flex-basis: 0;
    background: ${(props) => props.theme.colors.text.muted};

    &.wait {
      background: var(--t-brand);
    }

    &.download {
      background: ${(props) => props.theme.colors.text.green};
    }
  }

  .timing-labels {
    display: flex;
    flex-wrap: wrap;
    column-gap: 16px;
    row-gap: 2px;
    white-space: nowrap;
    margin-top: 6px;
    font-variant-numeric: tabular-nums;
    font-size: var(--t-font-size-xs);
    color: ${(props) => props.theme.colors.text.muted};
  }

  .timing-label.wait {
    color: ${(props) => props.theme.text};
  }
`;

export default StyledWrapper;
