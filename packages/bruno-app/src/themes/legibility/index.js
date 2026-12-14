import { getContrast, mix } from 'polished';

const AA = 4.5;

// The colour moved towards `towards` just far enough to read at 4.5:1 (WCAG AA) on every background given.
export const legibleOn = (backgrounds, color, towards) => {
  const all = [].concat(backgrounds);
  const reads = (candidate) => all.every((background) => getContrast(candidate, background) >= AA);
  let legible = color;
  for (let step = 1; !reads(legible) && step <= 20; step += 1) {
    legible = mix(step / 20, towards, color);
  }
  return legible;
};

const mapValues = (object, fn) => Object.fromEntries(Object.entries(object).map(([key, value]) => [key, fn(value)]));

/**
 * The theme with the colours that carry meaning in small text (request methods and protocols, response
 * status and the status bar) brought to 4.5:1 on the surfaces they appear on, keeping their hue.
 * Methods show on the sidebar and on the request pane; the status bar sits on the sidebar colour.
 */
export const withLegibleSignals = (theme) => {
  const surfaces = [theme.bg, theme.sidebar.bg];
  const onSurfaces = (color) => legibleOn(surfaces, color, theme.text);
  const onBackground = (color) => legibleOn(theme.bg, color, theme.text);

  return {
    ...theme,
    request: {
      ...theme.request,
      methods: mapValues(theme.request.methods, onSurfaces),
      gql: onSurfaces(theme.request.gql),
      grpc: onSurfaces(theme.request.grpc),
      ws: onSurfaces(theme.request.ws)
    },
    requestTabPanel: {
      ...theme.requestTabPanel,
      responseOk: onBackground(theme.requestTabPanel.responseOk),
      responseError: onBackground(theme.requestTabPanel.responseError),
      responseStatus: onBackground(theme.requestTabPanel.responseStatus)
    },
    statusBar: { ...theme.statusBar, color: legibleOn(theme.sidebar.bg, theme.statusBar.color, theme.text) }
  };
};
