import server from './app.config.ts';

const port = Number(process.env.PORT) || 2567;
await server.listen(port);
console.log(`Match server is running. Check it at http://localhost:${port}/health`);
