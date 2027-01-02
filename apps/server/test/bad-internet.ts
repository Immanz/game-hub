// Bad internet on your own computer: everything sent through here arrives late and unevenly,
// and the connection can be cut at any moment.
import { connect, createServer, type AddressInfo, type Socket } from 'node:net';

/** Each message waits `delay` ms plus up to `jitter` ms, in each direction. 200 means a 400 ms round trip. */
export async function badInternet(port: number, delay = 200, jitter = 50) {
  const open = new Set<Socket>();
  let works = true,
    silent = false;

  const pass = (from: Socket, to: Socket) => {
    let last = 0;
    const later = (action: () => void) => {
      // TCP keeps the order, so nothing may overtake what was sent before it.
      last = Math.max(last, Date.now() + delay + Math.random() * jitter);
      setTimeout(action, last - Date.now());
    };
    from.on('data', (data) => silent || later(() => to.writable && to.write(data)));
    from.on('end', () => later(() => to.end()));
    from.on('close', () => open.delete(from));
    from.on('error', () => to.destroy());
    open.add(from);
  };

  const proxy = createServer((phone) => {
    if (!works) return void phone.destroy();
    const server = connect(port, '127.0.0.1');
    pass(phone, server);
    pass(server, phone);
  });
  await new Promise<void>((done) => proxy.listen(0, '127.0.0.1', done));

  const cut = () => open.forEach((socket) => socket.destroy());
  return {
    address: `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`,
    /** Break every connection once. New ones work. */
    cut,
    /** No internet at all, until `restore`. */
    goOffline() {
      works = false;
      cut();
    },
    /** Nothing arrives any more, but the connection still looks open. */
    goSilent: () => void (silent = true),
    restore() {
      works = true;
      silent = false;
    },
    close() {
      works = false;
      cut();
      proxy.close();
    },
  };
}
