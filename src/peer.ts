import * as net from 'node:net';
import * as readline from 'node:readline';
import { encodeMessage, decodeMessage } from './protocol.js';
import type { Message } from './protocol.js';

export class Peer {
  private balance = 0;
  private socket: net.Socket | null = null;
  private rl: readline.Interface | null = null;
  private buffer = '';
  private server: net.Server | null = null;
  private listenPort: number | null = null;
  private password: string;

  constructor(password: string) {
    this.password = password;
  }

  /**
   * Start as listener (waits for the other peer to connect).
   */
  listen(port: number): void {
    this.listenPort = port;
    this.server = net.createServer((socket) => {
      console.log('Peer connecting... awaiting authentication.');
      this.handleIncomingAuth(socket);
    });

    this.server.listen(port, () => {
      console.log(`Waiting for peer on port ${port}...`);
    });

    this.server.on('error', (err) => {
      console.error(`Failed to listen on port ${port}: ${err.message}`);
      process.exit(1);
    });
  }

  /**
   * Start as connector (connects to a listening peer).
   */
  connect(host: string, port: number): void {
    const socket = net.connect({ host, port }, () => {
      console.log('Connected, authenticating...');
      // Send password to the listener
      socket.write(encodeMessage({ type: 'auth', password: this.password }));
    });

    let authBuffer = '';

    socket.on('data', (data) => {
      authBuffer += data.toString();
      const lines = authBuffer.split('\n');
      authBuffer = lines.pop() ?? '';

      for (const line of lines) {
        if (line.trim() === '') continue;
        const msg = decodeMessage(line);
        if (msg && msg.type === 'auth_result') {
          if (msg.success) {
            console.log('Authenticated!');
            // Remove this temporary listener and start the real session
            socket.removeAllListeners('data');
            this.startSession(socket);
          } else {
            console.error('Authentication failed. Wrong password.');
            socket.end();
            process.exit(1);
          }
        }
      }
    });

    socket.on('error', (err) => {
      console.error(`Failed to connect to ${host}:${port}: ${err.message}`);
      process.exit(1);
    });
  }

  /**
   * Listener-side: wait for auth message from the connector.
   */
  private handleIncomingAuth(socket: net.Socket): void {
    let authBuffer = '';

    const onData = (data: Buffer): void => {
      authBuffer += data.toString();
      const lines = authBuffer.split('\n');
      authBuffer = lines.pop() ?? '';

      for (const line of lines) {
        if (line.trim() === '') continue;
        const msg = decodeMessage(line);
        if (msg && msg.type === 'auth') {
          socket.removeListener('data', onData);

          if (msg.password === this.password) {
            socket.write(encodeMessage({ type: 'auth_result', success: true }));
            console.log('Peer authenticated!');
            this.startSession(socket);
          } else {
            socket.write(encodeMessage({ type: 'auth_result', success: false }));
            console.log('Peer failed authentication. Connection rejected.');
            socket.end();
          }
          return;
        }
      }
    };

    socket.on('data', onData);

    socket.on('error', () => {
      console.log('Connection error during authentication.');
    });

    // Timeout: if no auth within 10 seconds, close
    setTimeout(() => {
      if (!this.socket || this.socket !== socket) {
        console.log('Authentication timeout. Connection closed.');
        socket.destroy();
      }
    }, 3000);
  }

  /**
   * Once connected and authenticated, both peers use this same method.
   * Sets up the interactive CLI and message handling.
   */
  private startSession(socket: net.Socket): void {
    this.socket = socket;
    this.buffer = '';

    console.log('Welcome to your peering relationship!');

    // Handle incoming data from the other peer
    socket.on('data', (data) => {
      this.buffer += data.toString();
      this.processBuffer();
    });

    socket.on('end', () => {
      this.handleDisconnect('Peer disconnected.');
    });

    socket.on('error', (err) => {
      this.handleDisconnect(`Connection error: ${err.message}`);
    });

    // Set up interactive CLI
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      prompt: '> ',
    });

    this.rl.prompt();

    this.rl.on('line', (line) => {
      this.handleCommand(line.trim());
      if (this.rl) {
        this.rl.prompt();
      }
    });

    this.rl.on('close', () => {
      if (this.rl) {
        this.handleCommand('exit');
      }
    });
  }

  /**
   * Handle peer disconnection. Listener waits for a new connection,
   * connector exits.
   */
  private handleDisconnect(reason: string): void {
    console.log(`\n${reason}`);

    if (this.socket && !this.socket.destroyed) {
      this.socket.end();
    }
    this.socket = null;

    if (this.rl) {
      const rl = this.rl;
      this.rl = null;
      rl.close();
    }

    if (this.server) {
      console.log(`Balance preserved: ${this.balance}`);
      console.log(`Waiting for peer on port ${this.listenPort}...`);
    } else {
      process.exit(0);
    }
  }

  /**
   * Process the receive buffer, extracting complete NDJSON messages.
   */
  private processBuffer(): void {
    const lines = this.buffer.split('\n');
    this.buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (line.trim() === '') continue;
      const msg = decodeMessage(line);
      if (msg) {
        this.handleMessage(msg);
      }
    }
  }

  /**
   * Handle a message received from the other peer.
   */
  private handleMessage(msg: Message): void {
    switch (msg.type) {
      case 'payment':
        this.balance += msg.amount;
        readline.clearLine(process.stdout, 0);
        readline.cursorTo(process.stdout, 0);
        console.log(`You were paid ${msg.amount}!`);
        if (this.rl) {
          this.rl.prompt();
        }
        break;
    }
  }

  /**
   * Handle a CLI command from the user.
   */
  private handleCommand(input: string): void {
    const parts = input.split(/\s+/);
    const command = parts[0]?.toLowerCase();

    switch (command) {
      case 'balance':
        console.log(this.balance);
        break;

      case 'pay': {
        const amount = Number(parts[1]);
        if (!parts[1] || isNaN(amount) || amount <= 0) {
          console.log('Usage: pay <amount> (positive number)');
          break;
        }
        this.sendPayment(amount);
        break;
      }

      case 'exit':
      case 'quit':
        console.log('Goodbye.');
        this.exit();
        break;

      case '':
        break;

      default:
        console.log(`Unknown command: ${command}. Available: balance, pay <amount>, exit`);
    }
  }

  /**
   * Send a payment to the other peer.
   */
  private sendPayment(amount: number): void {
    if (!this.socket || this.socket.destroyed) {
      console.log('Not connected to a peer.');
      return;
    }

    this.balance -= amount;
    this.socket.write(encodeMessage({ type: 'payment', amount }));
    console.log('Sent');
  }

  /**
   * Full exit: close everything and terminate.
   */
  private exit(): void {
    if (this.socket && !this.socket.destroyed) {
      this.socket.end();
    }
    if (this.rl) {
      const rl = this.rl;
      this.rl = null;
      rl.close();
    }
    if (this.server) {
      this.server.close();
    }
    process.exit(0);
  }
}