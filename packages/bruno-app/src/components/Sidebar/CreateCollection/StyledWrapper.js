import styled from 'styled-components';

const StyledWrapper = styled.div`
  .project-optional {
    margin-left: 0.375rem;
    font-weight: normal;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .project-benefits {
    margin-top: 0.375rem;
    font-size: ${(props) => props.theme.font.size.xs};
    line-height: 1.4;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .advanced-options {
    .caret {
      color: ${(props) => props.theme.textLink};
      fill: ${(props) => props.theme.textLink};
    }
  }

  .report-issue-link {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    font-size: ${(props) => props.theme.font.size.sm};
    color: ${(props) => props.theme.textLink};
    cursor: pointer;
    transition: opacity 0.15s ease;

    &:hover {
      opacity: 0.8;
      text-decoration: underline;
    }

    svg {
      flex-shrink: 0;
    }
  }
`;

export default StyledWrapper;
