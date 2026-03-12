# Peer-to-Peer Balance CLI

A peer-to-peer balance tracking CLI that implements a peering relationship between two parties using direct TCP
communication.

## How it works

Two peers connect directly over TCP. One peer listens on a port, the other connects to it. Once connected, both can send
payments and check their balance. Each peer tracks their own balance locally — there is no server or remote state.

```
Alice (--listen 3000)          Bob (--connect localhost:3000)
┌──────────┐                   ┌──────────┐
│balance: 0│◄─────────────────►│balance: 0│
└──────────┘   TCP (bidir.)    └──────────┘

> pay 10
balance: -10 ──{payment:10}──► balance: +10
```

## Setup

```bash
npm install
```

## Usage

**With password:**

```bash
# Terminal 1 (Alice — listener)
./start-peer --listen 3000 --password mySecret

# Terminal 2 (Bob — connector)
./start-peer --connect localhost:3000 --password mySecret
```

**Without password:**

```bash
# Terminal 1 (Alice — listener)
./start-peer --listen 3000

# Terminal 2 (Bob — connector)
./start-peer --connect localhost:3000
```

The `--password` flag is optional. If provided, both peers must use the same password to establish a connection. If
omitted, no authentication is required.

### Commands

| Command        | Description                      |
|----------------|----------------------------------|
| `balance`      | Show your current balance        |
| `pay <amount>` | Send money to the connected peer |
| `exit` `quit`  | Disconnect and close the program |

### Example session (with password)

**Alice:**

```
$ ./start-peer --listen 3000 --password mySecret
Waiting for peer on port 3000...
Peer connecting... awaiting authentication.
Peer authenticated!
Welcome to your peering relationship!
> balance
0
> pay 10
Sent
> balance
-10
> exit
Goodbye.
```

**Bob:**

```
$ ./start-peer --connect localhost:3000 --password mySecret
Connected, authenticating...
Authenticated!
Welcome to your peering relationship!
> balance
0
You were paid 10!
> balance
10
> exit
Goodbye.
```

### Example session (without password)

**Alice:**

```
$ ./start-peer --listen 3000
Waiting for peer on port 3000...
Peer connecting... awaiting authentication.
Peer authenticated!
Welcome to your peering relationship!
> balance
0
> pay 5
Sent
> balance
-5
> exit
Goodbye.
```

**Bob:**

```
$ ./start-peer --connect localhost:3000
Connected, authenticating...
Authenticated!
Welcome to your peering relationship!
> balance
0
You were paid 5!
> balance
5
> exit
Goodbye.
```

## Sequence diagram

```mermaid
sequenceDiagram
    participant Alice as Alice (Listener)
    participant Bob as Bob (Connector)

    Note over Alice: ./start-peer --listen 3000 --password secret
    Note over Bob: ./start-peer --connect localhost:3000 --password secret

    Bob->>Alice: TCP connect
    Alice-->>Bob: TCP accept

    rect rgb(240, 248, 255)
        Note over Alice, Bob: Authentication Handshake
        Bob->>Alice: {"type":"auth","password":"secret"}
        Alice->>Alice: Verify password
        Alice->>Bob: {"type":"auth_result","success":true}
    end

    Note over Alice, Bob: Session active — both peers are symmetric

    rect rgb(245, 255, 245)
        Note over Alice, Bob: Payment Flow
        Alice->>Alice: balance -= 10
        Alice->>Bob: {"type":"payment","amount":10}
        Bob->>Bob: balance += 10
        Note over Alice: balance: -10
        Note over Bob: balance: 10
    end

    rect rgb(245, 255, 245)
        Note over Alice, Bob: Payment Flow (reverse)
        Bob->>Bob: balance -= 5
        Bob->>Alice: {"type":"payment","amount":5}
        Alice->>Alice: balance += 5
        Note over Alice: balance: -5
        Note over Bob: balance: 5
    end

    Bob->>Alice: TCP close
    Note over Alice: Peer disconnected. Balance preserved: -5
    Note over Alice: Waiting for peer on port 3000...
    Note over Bob: Goodbye.
```

## Authentication

Peers can optionally secure their connection with a shared password via `--password`. The handshake works as follows:

1. Connector sends an `auth` message with the password
2. Listener verifies and responds with `auth_result` (success/failure)
3. If authentication fails, the connection is rejected
4. If no password is provided by either side, the handshake passes with an empty string

A 3-second timeout is enforced — if the connector doesn't authenticate in time, the connection is dropped.

## Reconnection

If the connector disconnects, the listener preserves its balance and waits for a new peer to connect. This allows the
listener to maintain state across multiple sessions without persisting to disk.

## Design decisions

- **TCP direct (`node:net`)**: No external dependencies for networking. Once the TCP handshake is done, both peers are
  symmetric — the listener/connector distinction only matters during connection setup.
- **NDJSON protocol**: Messages are newline-delimited JSON. Simple to parse, handles partial TCP chunks via buffering,
  and easy to extend with new message types.
- **Single codebase**: Both peers run the exact same `Peer` class. The only difference is whether `listen()` or
  `connect()` is called at startup.
- **Local balance only**: Each peer tracks their own balance. No shared state, no remote storage.

## Project structure

```
src/
├── index.ts       # Entry point, CLI argument parsing
├── peer.ts        # Peer class: balance, socket, readline CLI
└── protocol.ts    # Message types, encode/decode (NDJSON)
```

## Tech stack

- **TypeScript** with strict mode
- **Node.js** built-in modules only (`net`, `readline`)
- **tsx** for direct TypeScript execution
