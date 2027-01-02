import styled from 'styled-components';

const StyledWrapper = styled.div`
  margin-top: 0.75rem;
  padding: 0 8px;
  font-size: var(--t-font-size-base);

  .mixer-title {
    font-size: var(--t-font-size-xs);
    font-weight: 600;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .mixer-part {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 4px 0;
  }

  .mixer-name {
    width: 10rem;
    flex-shrink: 0;
  }

  .mixer-why {
    font-size: var(--t-font-size-sm);
    color: ${(props) => props.theme.colors.text.muted};
  }

  .mixer-why.undecided {
    color: ${(props) => props.theme.colors.text.warning};
  }

  .mixer-footer {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: 0.5rem;
  }
`;

export default StyledWrapper;
