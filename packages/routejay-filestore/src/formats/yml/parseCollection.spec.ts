import parseCollection from './parseCollection';

// Typed `request.variables` propagate through parseCollection into the
// collectionRoot's vars.req with their dataType + coerced value.

describe('parseCollection — typed request.variables', () => {
  it('coerces typed values, preserves raw value on un-coercible input, and treats explicit string as the implicit default', () => {
    const yml = `opencollection: "1.0.0"
info:
  name: c

request:
  variables:
    - name: count
      value:
        type: number
        data: "42"
    - name: enabled
      value:
        type: boolean
        data: "true"
    - name: config
      value:
        type: object
        data: '{"a":1}'
    - name: greeting
      value:
        type: string
        data: hi
    - name: plain
      value: hello
    - name: cfg
      value:
        type: object
        data: 'not-json'
`;

    const { collectionRoot } = parseCollection(yml);
    const reqVars = collectionRoot.request!.vars!.req!;

    expect(reqVars).toHaveLength(6);
    expect(reqVars[0]).toMatchObject({ name: 'count', value: 42, dataType: 'number' });
    expect(reqVars[1]).toMatchObject({ name: 'enabled', value: true, dataType: 'boolean' });
    expect(reqVars[2]).toMatchObject({ name: 'config', value: { a: 1 }, dataType: 'object' });
    // Explicit `type: string` is the implicit default — no dataType materialized.
    expect(reqVars[3]).toMatchObject({ name: 'greeting', value: 'hi' });
    expect(reqVars[3].dataType).toBeUndefined();
    expect(reqVars[4]).toMatchObject({ name: 'plain', value: 'hello' });
    expect(reqVars[4].dataType).toBeUndefined();
    // Un-coercible: raw value preserved for the UI mismatch warning.
    expect(reqVars[5]).toMatchObject({ name: 'cfg', value: 'not-json', dataType: 'object' });
  });
});

describe('parseCollection — script execution flow', () => {
  it('reads flow: sequential from the routejay extension', () => {
    const yml = `opencollection: "1.0.0"
info:
  name: c
extensions:
  bruno:
    scripts:
      flow: sequential
`;
    const { routejayConfig } = parseCollection(yml);
    expect(routejayConfig.scripts?.flow).toBe('sequential');
  });

  it('reads flow: sandwich from the routejay extension', () => {
    const yml = `opencollection: "1.0.0"
info:
  name: c
extensions:
  bruno:
    scripts:
      flow: sandwich
`;
    const { routejayConfig } = parseCollection(yml);
    expect(routejayConfig.scripts?.flow).toBe('sandwich');
  });

  it('ignores an unrecognized flow value', () => {
    const yml = `opencollection: "1.0.0"
info:
  name: c
extensions:
  bruno:
    scripts:
      flow: parallel
`;
    const { routejayConfig } = parseCollection(yml);
    expect(routejayConfig.scripts?.flow).toBeUndefined();
  });

  it('has no scripts.flow when the file does not set one', () => {
    const { routejayConfig } = parseCollection('opencollection: "1.0.0"\ninfo:\n  name: c\n');
    expect(routejayConfig.scripts?.flow).toBeUndefined();
  });
});

describe('parseCollection — client certificates', () => {
  it('maps pem and pkcs12 certs to Routejay cert/pfx shapes', () => {
    const yml = `opencollection: "1.0.0"
info:
  name: c
config:
  clientCertificates:
    - domain: localhost
      type: pem
      certificateFilePath: ./certs/client-cert.pem
      privateKeyFilePath: ./certs/client-key.pem
      passphrase: secret
    - domain: example.com
      type: pkcs12
      pkcs12FilePath: ./certs/client.pfx
`;
    const { routejayConfig } = parseCollection(yml);

    expect(routejayConfig.clientCertificates.certs).toEqual([
      {
        domain: 'localhost',
        type: 'cert',
        certFilePath: './certs/client-cert.pem',
        keyFilePath: './certs/client-key.pem',
        passphrase: 'secret'
      },
      {
        domain: 'example.com',
        type: 'pfx',
        pfxFilePath: './certs/client.pfx',
        passphrase: ''
      }
    ]);
  });

  it('drops certs with an unrecognized type', () => {
    const yml = `opencollection: "1.0.0"
info:
  name: c
config:
  clientCertificates:
    - domain: localhost
      type: bogus
      certificateFilePath: ./certs/client-cert.pem
`;
    const { routejayConfig } = parseCollection(yml);

    expect(routejayConfig.clientCertificates.certs).toEqual([]);
  });

  it('reads a per-cert disabled flag when set to true, otherwise leaves it off', () => {
    const yml = `opencollection: "1.0.0"
info:
  name: c
config:
  clientCertificates:
    - domain: localhost
      type: pem
      certificateFilePath: ./certs/client-cert.pem
      privateKeyFilePath: ./certs/client-key.pem
      disabled: true
    - domain: example.com
      type: pkcs12
      pkcs12FilePath: ./certs/client.pfx
      disabled: true
    - domain: other.com
      type: pkcs12
      pkcs12FilePath: ./certs/other.pfx
`;
    const { routejayConfig } = parseCollection(yml);

    expect(routejayConfig.clientCertificates.certs[0].disabled).toBe(true);
    expect(routejayConfig.clientCertificates.certs[1].disabled).toBe(true);
    expect(routejayConfig.clientCertificates.certs[2]).not.toHaveProperty('disabled');
  });
});

describe('parseCollection — reading the collection version', () => {
  it('reads the version from the file as text', () => {
    const { routejayConfig } = parseCollection('opencollection: "1.0.0"\ninfo:\n  name: c\n  version: v1.0.0\n');
    expect(routejayConfig.version).toBe('v1.0.0');
  });

  it('turns a number version into text (2 becomes "2")', () => {
    const { routejayConfig } = parseCollection('opencollection: "1.0.0"\ninfo:\n  name: c\n  version: 2\n');
    expect(routejayConfig.version).toBe('2');
  });

  it('has no version when the file does not have one', () => {
    const { routejayConfig } = parseCollection('opencollection: "1.0.0"\ninfo:\n  name: c\n');
    expect(routejayConfig.version).toBeUndefined();
  });
});
