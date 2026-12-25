import styled from 'styled-components';

const StyledWrapper = styled.div`
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  gap: 6px;
  padding: 10px 14px;
  border-top: 1px solid ${(props) => props.theme.sidebar.dragbar};
  font-size: 11.5px;
  color: var(--t-colors-text-muted);

  .sidebar-footer-line {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

export default StyledWrapper;
