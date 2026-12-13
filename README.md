# Hayate client SDK

Dependency-free workspace client for web, mobile and desktop. Test with `npm test` on Node 22.19+. The adapter owns session cookies and the HTTPS origin. Import `connect` from `@hayate-agent/sdk/http` with a native fetch implementation, or `createClient` with a JSON request adapter for browsers. Create one client per profile.

```js
const client = connect(server, nativeFetch);
await client.redeem(pairingCode);
const workspace = await client.workspace();
const agents = await workspace.agents();
const state = await workspace.state();
```

Chat submissions use HTTP. A live command falling back to HTTP retains its operation ID. Never retry an uncertain submission with a new message ID.
