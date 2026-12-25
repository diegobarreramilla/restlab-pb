const inputsConfig = [
  {
    key: 'authorizationUrl',
    labelKey: 'REQUEST_PANE.AUTHORIZATION_URL'
  },
  {
    key: 'accessTokenUrl',
    labelKey: 'REQUEST_PANE.ACCESS_TOKEN_URL'
  },
  {
    key: 'clientId',
    labelKey: 'REQUEST_PANE.CLIENT_ID'
  },
  {
    key: 'clientSecret',
    labelKey: 'REQUEST_PANE.CLIENT_SECRET',
    isSecret: true
  },
  {
    key: 'scope',
    labelKey: 'REQUEST_PANE.SCOPE'
  },
  {
    key: 'state',
    labelKey: 'REQUEST_PANE.STATE',
    tooltipKey: 'REQUEST_PANE.STATE_GENERATED_IF_EMPTY'
  }
];

export { inputsConfig };
