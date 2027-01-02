const { connectInspector } = require('./inspector');

class Socket extends EventTarget {
  readyState = 1;

  constructor() {
    super();
    Socket.last = this;
    setTimeout(() => this.dispatchEvent(new Event('open')));
  }

  send() {}

  close() {
    this.readyState = 3;
    this.dispatchEvent(new Event('close'));
  }

  receive(data) {
    this.dispatchEvent(Object.assign(new Event('message'), { data }));
  }
}

const listOf = (targets) => async () => ({ json: async () => targets });

describe('the connection to the inspector of a server', () => {
  it.each(['not json', 'null', '7'])('ends when what answers is not Node.js: %s', async (data) => {
    const session = await connectInspector(9229, { fetchList: listOf([{ type: 'node', id: 'a-1' }]), Socket });
    const asked = session.send('Runtime.enable');
    Socket.last.receive(data);
    await expect(asked).rejects.toMatchObject({ code: 'closed' });
  });

  it('does not go where the port says', async () => {
    await expect(connectInspector(9229, { fetchList: listOf([{ type: 'node', id: '../x@evil.example/' }]), Socket })).rejects.toMatchObject({ code: 'not-node' });
  });
});
