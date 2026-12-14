import http from 'node:http';
import { AddressInfo } from 'node:net';
import { createTimelineHttpAgentClass, TimelineEntry } from './timeline-agent';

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

    await new Promise<void>((resolve, reject) => {
      http.get({ host: 'localhost', port, agent }, (res) => {
        res.resume();
        res.on('end', resolve);
      }).on('error', reject);
    });
    agent.destroy();

    // A lookup that finds several addresses logs each of them.
    const phases = [...new Set(timeline.filter((entry) => entry.phase).map((entry) => entry.phase))];
    expect(phases).toEqual(['connecting', 'dns', 'connected']);
  });
});
