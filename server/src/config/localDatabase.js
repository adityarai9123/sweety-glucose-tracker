// Only direct loopback URLs are accepted. Query options can override the target.
export function requireLocalUrl(connectionString, database) {
  const url = URL.canParse(connectionString) && new URL(connectionString);
  if (!url || !['postgres:', 'postgresql:'].includes(url.protocol) ||
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
      url.pathname !== '/' + database || url.search || url.hash) {
    throw new Error('Expected a direct local connection to ' + database);
  }
  return connectionString;
}

export async function verifyLocalDatabase(client, database) {
  const { rows } = await client.query(
    'SELECT current_database() AS name, host(inet_server_addr()) AS address',
  );
  if (rows[0]?.name !== database || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(rows[0].address)) {
    throw new Error('Unexpected database or server address');
  }
}
