import React from 'react';
import { Trans as I18nextTrans } from 'react-i18next';

// Values (a collection name, a file path) are text, never markup. With escapeValue off, react-i18next
// would parse a value like `a<b>` as a tag; escaping it first and unescaping after the markup is
// parsed shows it exactly as written.
const ESCAPED_VALUES = { interpolation: { escapeValue: true } };

const Trans = ({ tOptions, ...props }) => (
  <I18nextTrans tOptions={{ ...ESCAPED_VALUES, ...tOptions }} shouldUnescape {...props} />
);

export default Trans;
