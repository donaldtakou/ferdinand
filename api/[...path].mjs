import { handleRequest } from '../src/server.mjs';

export default function handler(req, res) {
  req.url = (req.url || '/').replace(/^\/api(?=\/|$)/, '') || '/';
  return handleRequest(req, res);
}
