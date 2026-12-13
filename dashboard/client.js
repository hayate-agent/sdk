export { createLiveTransport } from './public/live-transport.js';
import { createCommandChannel } from './public/command-channel.js';

// One client per signed-in profile. The adapter owns origin, cookies and HTTP errors.
export function createClient(request) {
  return {
    devices: () => request('/api/auth/devices'),
    pair: () => request('/api/auth/devices', { action: 'pair' }),
    redeem: code => request('/api/auth/devices', { action: 'redeem', code }),
    revoke: device => request('/api/auth/devices', { action: 'revoke', device }),
    auth: () => request('/api/auth'),
    login: (username, password) => request('/api/auth/login', { username, password }),
    logout: () => request('/api/auth/logout', {}),
    async workspace({ command = () => false } = {}) {
      const start = Date.now();
      const capabilities = await request('/api/workspace/capabilities');
      const serverOffsetMs = Number.isFinite(capabilities.serverTime) ? capabilities.serverTime - (start + Date.now()) / 2 : 0;
      const reads = new Map();
      const commands = capabilities['browser-commands-v1'] === 1 && createCommandChannel({
        serverOffsetMs, transport: { command },
        post: ({ agentId, opId, capability, input }) => request(`/api/workspace/agents/${encodeURIComponent(agentId)}/request`, { opId, capability, input }),
      });
      function peerRequest(agentId, capability, input) {
        if (!agentId || agentId === '.' || agentId === '..') throw Error('Invalid agent ID');
        const path = `/api/workspace/agents/${encodeURIComponent(agentId)}`;
        // Never journal account setup secrets or fill the replay ledger with status checks.
        if (input.action === 'hermes-mcp-server' || input.action === 'new-chat-models' || (input.action === 'create' && input.async === true)) {
          return request(`${path}/request`, { capability, input });
        }
        if (capabilities['browser-live-v1'] === 1 && isRead(capability, input)) {
          const url = `${path}/read?${new URLSearchParams({ capability, input: JSON.stringify(input) })}`;
          if (input.action === 'slash-commands') return request(url);
          if (!reads.has(url)) {
            const pending = request(url);
            reads.set(url, pending);
            const done = () => reads.delete(url);
            pending.then(done, done);
          }
          return reads.get(url).then(value => typeof structuredClone === 'function' ? structuredClone(value) : JSON.parse(JSON.stringify(value)));
        }
        return commands ? commands.run({ agentId, capability, input }) : request(`${path}/request`, { capability, input });
      }
      return {
        capabilities, serverOffsetMs, peerRequest,
        state: () => request('/api/workspace/state'),
        agents: async () => capabilities['agent-hub'] === 1 ? (await request('/api/workspace/agents')).agents : [],
        onAck: frame => { if (commands) commands.receive(frame); },
        onClose: () => { if (commands) commands.disconnected(); },
      };
    },
  };
}

function isRead(capability, input) {
  return ['list', 'read', 'resolve', 'submission-status', 'fork-eligibility', 'changes', 'image-read', 'outline', 'around', 'work', 'work-step', 'models', 'directories', 'orders', 'slash-commands', 'external-mcp-orders', 'external-mcp-tools'].includes(input.action)
    || ['pi-chats', 'sessions'].includes(input.action) && ['list', 'preview'].includes(input.operation)
    || capability === 'projects' && input.action === 'catalog' && ['providers', 'organizations', 'repositories'].includes(input.operation)
    || input.action === 'dashboard-tools' && (input.op === 'list' || input.op === 'call' && input.readOnly === true);
}
