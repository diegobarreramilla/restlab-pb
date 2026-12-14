import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { AddressInfo } from 'node:net';
import { createTimelineAgentClass, createTimelineHttpAgentClass, TimelineEntry } from './timeline-agent';

const phasesOf = (timeline: TimelineEntry[]) => [...new Set(timeline.filter((entry) => entry.phase).map((entry) => entry.phase))];

const getThrough = (get: typeof http.get, options: http.RequestOptions) => new Promise<void>((resolve, reject) => {
  get(options, (res) => {
    res.resume();
    res.on('end', resolve);
  }).on('error', reject);
});

describe('timeline agent connection phases', () => {
  let server: http.Server;
  let port: number;

  beforeAll(async () => {
    server = http.createServer((req, res) => res.end('ok'));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as AddressInfo).port;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('marks the connection attempt and the connection for the timing bar', async () => {
    const timeline: TimelineEntry[] = [];
    const TimelineHttpAgent = createTimelineHttpAgentClass(http.Agent);
    const agent = new TimelineHttpAgent({}, timeline);

    await getThrough(http.get, { host: 'localhost', port, agent });
    agent.destroy();

    // A lookup that finds several addresses logs each of them.
    expect(phasesOf(timeline)).toEqual(['connecting', 'dns', 'connected']);
  });
});

describe('timeline agent TLS phase', () => {
  let server: https.Server;
  let port: number;

  beforeAll(async () => {
    const fixture = (name: string) => fs.readFileSync(path.join(__dirname, 'fixtures', name));
    server = https.createServer({ cert: fixture('localhost.crt'), key: fixture('localhost.key') }, (req, res) => res.end('ok'));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as AddressInfo).port;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('marks the end of the TLS handshake after the connection', async () => {
    const timeline: TimelineEntry[] = [];
    const TimelineAgent = createTimelineAgentClass(https.Agent);
    const agent = new TimelineAgent({ rejectUnauthorized: false }, timeline);

    await getThrough(https.get, { host: 'localhost', port, agent });
    agent.destroy();

    expect(phasesOf(timeline)).toEqual(['connecting', 'dns', 'connected', 'tls']);
  });
});
