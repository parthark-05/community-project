import dns from 'node:dns'

// Tells Node.js which DNS servers to use for lookups such as the Atlas SRV records.
// This affects only this backend process, not your Windows network settings.
export function configureDns(servers) {
  // An empty list keeps the system's default DNS servers
  if (servers.length === 0) return

  try {
    dns.setServers(servers)
  } catch {
    throw new Error('DNS_SERVERS must be a comma-separated list of IP addresses, for example 1.1.1.1')
  }
  console.log(`Using DNS servers: ${servers.join(', ')}`)
}
