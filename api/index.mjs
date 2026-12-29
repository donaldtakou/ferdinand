import { handleRequest } from '../src/server.mjs';

export default function handler(req, res) {
  req.url = `/${new URL(req.url || '/', 'https://vercel.local').search}`;
  return handleRequest(req, res);
}
