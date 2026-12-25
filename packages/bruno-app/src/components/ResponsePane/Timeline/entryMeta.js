// Keys must match getEntryKind() in buildEntries.js.
// `kind` is a stable identifier used for data-testids (e.g. timeline-badge-pre).
export const ENTRY_KINDS = {
  main: { kind: 'main', chipLabelKey: 'COMMON.REQUEST', badgeLabel: 'request', badgeClass: 'tl-badge tl-badge--main' },
  oauth: { kind: 'oauth', chipLabelKey: 'RESPONSE_PANE.OAUTH', badgeLabel: 'oauth2.0', badgeClass: 'tl-badge tl-badge--oauth2' },
  pre: { kind: 'pre', chipLabelKey: 'RESPONSE_PANE.PRE_REQUEST', badgeLabel: 'sendRequest', badgeClass: 'tl-badge tl-badge--scripted' },
  post: { kind: 'post', chipLabelKey: 'RESPONSE_PANE.POST_RESPONSE', badgeLabel: 'runRequest', badgeClass: 'tl-badge tl-badge--run-request' }
};

export const FILTER_CHIPS = [
  { id: 'all', labelKey: 'COMMON.ALL' },
  { id: 'main', labelKey: ENTRY_KINDS.main.chipLabelKey },
  { id: 'pre', labelKey: ENTRY_KINDS.pre.chipLabelKey },
  { id: 'post', labelKey: ENTRY_KINDS.post.chipLabelKey },
  { id: 'oauth', labelKey: ENTRY_KINDS.oauth.chipLabelKey }
];

export const getBadge = ({ source, isOauth2 }) => {
  if (isOauth2) return ENTRY_KINDS.oauth;
  if (!source || source === 'main') return ENTRY_KINDS.main;
  if (source === 'runRequest') return ENTRY_KINDS.post;
  return ENTRY_KINDS.pre;
};
