import { Fragment } from 'react';
import StyledWrapper from './StyledWrapper';

// `<redacted>`, or `<redacted:3>` when the value is numbered so it can be put back.
const HIDDEN_VALUE_PATTERN = /(<redacted(?::\d+)?>)/;

/** Text about to leave Routejay, with each place where a value was held back marked. */
const HiddenValueText = ({ text }) => text.split(HIDDEN_VALUE_PATTERN).map((part, index) => (
  index % 2 === 1
    ? <StyledWrapper key={index} className="hidden-value">{part}</StyledWrapper>
    : <Fragment key={index}>{part}</Fragment>
));

export default HiddenValueText;
