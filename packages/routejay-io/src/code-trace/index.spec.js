const ts = require('typescript');
const { readTracePoints, explainRun } = require('.');

const pointsAt = (trace) => trace.points.map(({ fn, line, endLine }) => [trace.functions[fn].name, line, endLine]);

describe('the places where a request can be seen to pass', () => {
  it('are none in code too nested to go through', () => {
    expect(readTracePoints({ source: `const a = () => { b()${'.then((r) => r)'.repeat(5000)}; }` })).toBe(null);
  });

  it('are the statements inside functions, each told with the function a person would name', () => {
    const trace = readTracePoints({ source: `const app = make();
app.get('/orders/:id', async (req, res) => {
  const rows = list.map((one) => one.id);
  try {
    res.json(rows);
  } catch (error) {
    next(error);
  }
});
class Orders {
  find(id) { return this.rows[id]; }
}
const double = (n) => n * 2;
` });
    expect(pointsAt(trace)).toEqual([['GET /orders/:id', 3, 3], ['GET /orders/:id', 3, 3], ['GET /orders/:id', 5, 5], ['GET /orders/:id', 7, 7], ['Orders.find', 11, 11], ['double', 13, 13]]);
  });

  it('keep their name when they are given to a function that wraps them', () => {
    const trace = readTracePoints({ source: `router.get('/orders', asyncHandler(async (req, res) => { res.json([]); }));
exports.create = asyncHandler(async (req, res) => { res.json({}); });
const needUser = /* @__PURE__ */ __name((req, res, next) => { next(); }, 'needUser');
const list = async () => {
  const rows = pick((one) => { return one.id; });
};
` });
    expect(pointsAt(trace).map(([name]) => name)).toEqual(['GET /orders', 'create', 'needUser', 'list', 'list']);
  });

  it('are on the lines of the TypeScript file when there is a source map', () => {
    const source = `interface Order {
  id: number;
}

enum State { New, Paid }

export const total = (orders: Order[]): number => {
  if (!orders.length) {
    return State.New;
  }
  return orders.length;
};
`;
    const { outputText, sourceMapText } = ts.transpileModule(source, { fileName: 'total.ts', compilerOptions: { module: 'commonjs', target: 'es2020', sourceMap: true, inlineSources: true } });
    const trace = readTracePoints({ source: outputText, sourceMap: sourceMapText });
    expect(pointsAt(trace).filter(([name]) => name === 'total')).toEqual([['total', 8, 9], ['total', 9, 9], ['total', 11, 11]]);
    expect(trace.sources).toEqual([{ name: 'total.ts', content: source }]);
  });

  it('are none in what cannot be read', () => {
    expect(readTracePoints({ source: 'const = ;' })).toBe(null);
    expect(readTracePoints({ source: 'const a = 1;', sourceMap: '{' })).toBe(null);
  });
});

describe('what a request ran', () => {
  const source = `const save = (order) => {
  const row = build(order);
  store(row);
  return row;
};
const build = (order) => {
  if (order.old) {
    return null;
  }
  return order.items.first;
};
`;
  const script = { first: 100, path: '/save.js', trace: readTracePoints({ source }), files: ['save.js'] };

  it('leaves the lines of the branch not taken apart', () => {
    const { functions, end } = explainRun({ scripts: [script], hits: [100, 103, 105, 101, 102], stack: [{ path: '/save.js', line: 4, column: 9 }] });
    expect(functions.map(({ name, last }) => [name, last.line])).toEqual([['save', 4], ['build', 10]]);
    expect(functions[1].lines.map(({ state }) => state)).toEqual([null, 'run', 'skipped', 'run', 'run', null]);
    expect(end).toEqual({ file: 'save.js', line: 4, code: 'return row;', why: 'sent' });
  });

  it('says where it threw only when the answer is a failure', () => {
    const hits = [100, 103, 105];
    expect(explainRun({ scripts: [script], hits, status: 500 }).end).toEqual({ file: 'save.js', line: 2, code: 'const row = build(order);', why: 'threw' });
    expect(explainRun({ scripts: [script], hits }).end.why).toBe('last');
  });

  it('leaves out the code that is not of the project', () => {
    expect(explainRun({ scripts: [{ ...script, files: [null] }], hits: [100] })).toEqual({ functions: [], hiddenCount: 0, end: null });
  });
});

describe('the line that decided an answer', () => {
  // Each text is where the request got to, in order; `sending` is what was running when it left.
  const endOf = (source, { ran, sending = [], status }) => {
    const trace = readTracePoints({ source });
    const lines = source.split('\n');
    const numberOf = (text) => {
      const line = lines.findIndex((one) => one.includes(text)) + 1;
      const column = lines[line - 1].indexOf(text);
      const id = trace.points.findIndex((point) => point.at.line === line && point.at.column === column);
      expect(id).not.toBe(-1);
      return id;
    };
    const stack = sending.map((text) => ({ path: 'a.js', line: trace.points[numberOf(text)].at.line, column: trace.points[numberOf(text)].at.column }));
    const { end } = explainRun({ scripts: [{ first: 0, path: 'a.js', trace, files: ['a.js'] }], hits: ran.map(numberOf), stack, status });
    return `${end.why}: ${end.code}`;
  };

  const express = `const log = (req, res, next) => {
  next();
};
const show = async (req, res, next) => {
  try {
    const order = await find(req.id);
    res.json(order);
  } catch (error) {
    next(error);
  }
};
const find = async (id) => {
  if (id < 0) {
    throw new NotFound();
  }
  return rows[id];
};
const onError = (err, req, res, next) => {
  res.status(err.status).json({});
};
`;

  it('is the error that was thrown, not the code that answers every error', () => {
    const ran = ['next();', 'const order', 'if (id', 'throw new', 'next(error);', 'res.status('];
    expect(endOf(express, { ran, sending: ['res.status('], status: 404 })).toBe('threw: throw new NotFound();');
  });

  it('is where a promise was turned down', () => {
    const source = `const read = () => new Promise((resolve, reject) => {
  open((error, data) => {
    if (error) {
      reject(error);
      return;
    }
    resolve(data);
  });
});
`;
    expect(endOf(source, { ran: ['open(', 'if (error)', 'reject(error)', 'return;'], status: 500 })).toBe('threw: reject(error);');
  });

  it('is not the code that let it go on to a library', () => {
    expect(endOf(express, { ran: ['next();'], sending: ['next();'], status: 404 })).toBe('passed: next();');
  });

  const koa = `const time = async (ctx, next) => {
  await next();
  ctx.set('X-Time', '1');
};
const show = async (ctx) => {
  const order = await find(ctx.id);
  if (!order) ctx.throw(404);
  ctx.body = order;
};
const find = async (id) => {
  return rows[id];
};
`;

  it('is what set the body when it leaves later, and not what ran after it', () => {
    const ran = ['await next();', 'const order', 'return rows', 'if (!order)', 'ctx.body', 'ctx.set('];
    expect(endOf(koa, { ran, status: 200 })).toBe('sent: ctx.body = order;');
    expect(endOf(koa, { ran: [...ran.slice(0, 4), 'ctx.throw'], status: 404 })).toBe('threw: if (!order) ctx.throw(404);');
    expect(endOf(koa, { ran: ['await next();'], status: 401 })).toBe('passed: await next();');
    expect(endOf(koa, { ran: ['await next();', 'ctx.set('], status: 404 })).toMatch('passed');
  });

  const nest = `class LogInterceptor {
  intercept(context, next) {
    return next.handle().pipe(tap(() => console.log('after')));
  }
}
class RolesGuard {
  canActivate(context) {
    return context.user !== null;
  }
}
class Cats {
  findAll() {
    return this.cats;
  }
  check(token) {
    try {
      verify(token);
      return true;
    } catch (error) {
      return false;
    }
  }
}
`;

  it('is the last function it got to when a library sends what the code returns', () => {
    expect(endOf(nest, { ran: ['return context.user', 'return next.handle', 'return this.cats', 'console.log('], status: 200 })).toBe('last: return this.cats;');
    expect(endOf(nest, { ran: ['return context.user'], status: 403 })).toBe('last: return context.user !== null;');
  });

  it('is what gave the answer when the server puts something in the place of the one that sends it', () => {
    const source = `const slow = (req, res) => {
  res.end = (text) => {
    end(text);
  };
  res.json(order);
};
`;
    expect(endOf(source, { ran: ['res.end = ', 'res.json(order)', 'end(text);'], sending: ['end(text);'], status: 200 })).toBe('sent: res.json(order);');
  });

  it('is not an error that was dealt with on the way', () => {
    expect(endOf(nest, { ran: ['verify(token)', 'return false', 'return this.cats'], status: 409 })).toBe('last: return this.cats;');
  });
});
