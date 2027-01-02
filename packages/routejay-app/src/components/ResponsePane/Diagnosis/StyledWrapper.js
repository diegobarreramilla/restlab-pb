import styled from 'styled-components';

const StyledWrapper = styled.div`
  height: 100%;
  overflow-y: auto;
  padding: 0.5rem 0.25rem 1rem;
  font-size: ${(props) => props.theme.font.size.sm};

  code,
  pre {
    font-family: var(--ui-mono);
    user-select: text;
  }

  .summary {
    padding-bottom: 1rem;
    font-size: ${(props) => props.theme.font.size.base};
    font-weight: 500;
  }

  .place-code {
    display: block;
    margin-top: 0.25rem;
    overflow: hidden;
    color: ${(props) => props.theme.colors.text.muted};
    font-size: ${(props) => props.theme.font.size.sm};
    font-weight: 400;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .step {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.25rem;
    padding: 0 0 1rem 1rem;
    border-left: 1px solid ${(props) => props.theme.border.border1};

    &::before {
      position: absolute;
      top: 0.35rem;
      left: -4px;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: ${(props) => props.theme.colors.text.muted};
      content: '';
    }

    &:last-child {
      border-left-color: transparent;
    }

    > *,
    form {
      max-width: 100%;
    }
  }

  h3 {
    display: flex;
    gap: 0.75rem;
    font-weight: 500;
  }

  p,
  .muted {
    color: ${(props) => props.theme.colors.text.muted};
    overflow-wrap: anywhere;
  }

  .place,
  .action {
    color: ${(props) => props.theme.textLink};
    font-weight: 400;

    &:hover {
      text-decoration: underline;
    }
  }

  .functions {
    width: 100%;
  }

  .function-head {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.75rem;
  }

  .function-toggle {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    text-align: left;
    overflow-wrap: anywhere;
  }

  .function-code {
    max-height: 20rem;
    margin: 0.25rem 0;
    padding: 0.5rem 0;
    overflow: auto;
    background: ${(props) => props.theme.background.mantle};
  }

  .code-line {
    width: max-content;
    min-width: 100%;
    padding-right: 0.75rem;
    border-left: 2px solid transparent;

    &.is-skipped {
      opacity: 0.45;
    }

    &.is-end {
      border-left-color: ${(props) => props.theme.textLink};
    }
  }

  .line-number {
    display: inline-block;
    width: 3rem;
    padding-right: 0.75rem;
    color: ${(props) => props.theme.colors.text.muted};
    text-align: right;
    user-select: none;
  }

  .command {
    display: inline-block;
    margin: 0.25rem 0;
    padding: 0.25rem 0.5rem;
    background: ${(props) => props.theme.background.mantle};
  }

  .connect-row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin: 0.25rem 0 0.5rem;

    input {
      width: 4.5rem;
      padding: 0.125rem 0.375rem;
      border: 1px solid ${(props) => props.theme.input.border};
      border-radius: ${(props) => props.theme.border.radius.sm};
      background: ${(props) => props.theme.input.bg};
    }
  }

  button:focus-visible,
  input:focus-visible,
  pre:focus-visible {
    outline: 2px solid ${(props) => props.theme.dropdown.focusRing};
    outline-offset: 1px;
  }
`;

export default StyledWrapper;
