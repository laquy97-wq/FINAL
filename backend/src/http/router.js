// Bảng route rất nhỏ: route('GET', '/posts/:id', handler).
export function createRouter() {
  const routes = [];
  return {
    route(method, pattern, handler) {
      routes.push({ method, handler, regex: new RegExp(`^${pattern.replace(/:id/g, '(?<id>[A-Za-z0-9_-]{1,40})')}$`) });
    },
    find(method, pathname) {
      for (const r of routes) {
        const match = r.method === method && r.regex.exec(pathname);
        if (match) return { handler: r.handler, params: match.groups || {} };
      }
      return null;
    }
  };
}
