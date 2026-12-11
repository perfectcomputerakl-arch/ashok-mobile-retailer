import { api } from './api.js';
export default {async fetch(req,env){const u=new URL(req.url);if(u.pathname.startsWith('/api/'))return api(req,env);return env.ASSETS.fetch(req)}};
