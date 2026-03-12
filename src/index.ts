import { Peer } from './peer.js';

interface ListenConfig {
  mode: 'listen';
  port: number;
  password: string;
}

interface ConnectConfig {
  mode: 'connect';
  host: string;
  port: number;
  password: string;
}

function parseArgs(): ListenConfig | ConnectConfig {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    printUsage();
    process.exit(1);
  }

  // Extract optional password from args
  const passwordIdx = args.indexOf('--password');
  const passwordShortIdx = args.indexOf('-p');
  const pwIdx = passwordIdx !== -1 ? passwordIdx : passwordShortIdx;
  const password = pwIdx !== -1 && args[pwIdx + 1] ? args[pwIdx + 1]! : '';

  const flag = args[0];

  if (flag === '--listen' || flag === '-l') {
    const port = Number(args[1]);
    if (!args[1] || isNaN(port) || port < 1 || port > 65535) {
      console.error('Error: --listen requires a valid port number (1-65535)');
      process.exit(1);
    }
    return { mode: 'listen', port, password };
  }

  if (flag === '--connect' || flag === '-c') {
    const address = args[1];
    if (!address) {
      console.error('Error: --connect requires host:port');
      process.exit(1);
    }
    const lastColon = address.lastIndexOf(':');
    if (lastColon === -1) {
      console.error('Error: --connect format should be host:port (e.g., localhost:3000)');
      process.exit(1);
    }
    const host = address.substring(0, lastColon);
    const port = Number(address.substring(lastColon + 1));
    if (isNaN(port) || port < 1 || port > 65535) {
      console.error('Error: invalid port number');
      process.exit(1);
    }
    return { mode: 'connect', host, port, password };
  }

  printUsage();
  process.exit(1);
}

function printUsage(): void {
  console.log(`
Usage:
  start-peer --listen <port> [--password <secret>]
  start-peer --connect <host:port> [--password <secret>]

Examples:
  start-peer --listen 3000 --password mySecret
  start-peer --connect localhost:3000 --password mySecret
  start-peer --listen 3000                          # no authentication
`);
}

const config = parseArgs();
const peer = new Peer(config.password);

if (config.mode === 'listen') {
  peer.listen(config.port);
} else {
  peer.connect(config.host, config.port);
}