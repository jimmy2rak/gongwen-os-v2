'use strict';

/**
 * Personal blog server — pure Node.js 20, zero external dependencies.
 * Listens on process.env.PORT (default 8000), binds 0.0.0.0.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const store = require('./store');
const views = require('./views');
const { escapeHtml: esc } = require('./md');

const PORT = Number(process.env.PORT) || 8000;
const HOST = '0.0.0.0';
const SESSION_COOKIE = 'blog_session';
const PAGE_SIZE = 8;

// ---------- helpers ----------

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function currentUser(req) {
  return store.getSessionUser(parseCookies(req)[SESSION_COOKIE]);
}

function sendHtml(res, status, html, headers) {
  res.writeHead(status, Object.assign({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }, headers));
  res.end(html);
}

function sendJson(res, status, obj, headers) {
  res.writeHead(status, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, headers));
  res.end(JSON.stringify(obj));
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

function redirect(res, location, headers) {
  res.writeHead(302, Object.assign({ Location: location }, headers));
  res.end();
}

function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('payload too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const raw = await readBody(req);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch (e) {
    const err = new Error('invalid JSON body');
    err.status = 400;
    throw err;
  }
}

function publicUser(u) {
  return u ? { id: u.id, username: u.username, displayName: u.displayName, role: u.role } : null;
}

function postSummary(p, users) {
  const author = users.find((u) => u.id === p.authorId);
  return {
    id: p.id,
    title: p.title,
    summary: p.summary,
    tags: p.tags,
    status: p.status,
    views: p.views || 0,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    publishedAt: p.publishedAt,
    authorId: p.authorId,
    authorName: author ? author.displayName : '',
  };
}

const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function serveStatic(req, res, pathname) {
  const root = path.join(__dirname, 'public');
  const rel = pathname.replace(/^\/+/, '') || 'index.html';
  const filePath = path.normalize(path.join(root, rel));
  if (!filePath.startsWith(root + path.sep)) {
    sendError(res, 403, 'forbidden');
    return;
  }
  fs.readFile(filePath, (err, buf) => {
    if (err) {
      sendError(res, 404, 'not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'public, max-age=300',
    });
    res.end(buf);
  });
}

// ---------- API handlers ----------

const api = {};

api['POST /api/login'] = async (req, res) => {
  const body = await readJson(req);
  const user = store.findUserByName(body.username);
  if (!user || user.disabled || !store.verifyPassword(body.password || '', user.salt, user.passwordHash)) {
    sendError(res, 401, '用户名或密码错误');
    return;
  }
  const token = store.createSession(user.id);
  const cookie = `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${7 * 24 * 3600}`;
  sendJson(res, 200, { ok: true, user: publicUser(user) }, { 'Set-Cookie': cookie });
};

api['POST /api/logout'] = async (req, res) => {
  store.destroySession(parseCookies(req)[SESSION_COOKIE]);
  const cookie = `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`;
  sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookie });
};

api['GET /api/session'] = async (req, res) => {
  sendJson(res, 200, { user: publicUser(currentUser(req)) });
};

function canManagePosts(user) {
  return user && (user.role === 'admin' || user.role === 'editor');
}

api['GET /api/posts'] = async (req, res, url, user) => {
  const q = url.searchParams;
  const status = q.get('status') || 'published';
  const tag = (q.get('tag') || '').trim();
  const kw = (q.get('q') || '').trim().toLowerCase();
  const page = Math.max(1, parseInt(q.get('page') || '1', 10) || 1);
  const users = store.listUsers();

  let posts = store.listPosts().slice();
  const manager = canManagePosts(user);
  if (status === 'draft' || status === 'all') {
    if (!manager) posts = posts.filter((p) => p.status === 'published');
  } else {
    posts = posts.filter((p) => p.status === 'published');
  }
  if (tag) posts = posts.filter((p) => (p.tags || []).includes(tag));
  if (kw) posts = posts.filter((p) => p.title.toLowerCase().includes(kw));
  posts.sort((a, b) => (b.publishedAt || b.createdAt) - (a.publishedAt || a.createdAt));

  const total = posts.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const slice = posts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  sendJson(res, 200, { posts: slice.map((p) => postSummary(p, users)), total, page, totalPages });
};

api['GET /api/posts/:id'] = async (req, res, url, user, params) => {
  const post = store.findPostById(params.id);
  if (!post) {
    sendError(res, 404, '文章不存在');
    return;
  }
  if (post.status !== 'published' && !canManagePosts(user)) {
    sendError(res, 403, '无权查看该文章');
    return;
  }
  sendJson(res, 200, { post: Object.assign(postSummary(post, store.listUsers()), { content: post.content }) });
};

function validatePostFields(body) {
  const fields = {};
  if (body.title !== undefined) {
    const t = String(body.title).trim();
    if (!t || t.length > 120) throw badRequest('标题不能为空且不超过 120 字');
    fields.title = t;
  }
  if (body.summary !== undefined) fields.summary = String(body.summary).slice(0, 300);
  if (body.content !== undefined) fields.content = String(body.content).slice(0, 200 * 1024);
  if (body.status !== undefined) fields.status = body.status === 'published' ? 'published' : 'draft';
  if (body.tags !== undefined) {
    if (!Array.isArray(body.tags)) throw badRequest('标签格式错误');
    fields.tags = body.tags;
  }
  return fields;
}

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

api['POST /api/posts'] = async (req, res, url, user) => {
  if (!canManagePosts(user)) {
    sendError(res, 403, '需要编辑或管理员权限');
    return;
  }
  const body = await readJson(req);
  const fields = validatePostFields(body);
  if (!fields.title) throw badRequest('标题不能为空');
  const post = store.createPost(fields, user.id);
  sendJson(res, 200, { post: Object.assign(postSummary(post, store.listUsers()), { content: post.content }) });
};

api['PUT /api/posts/:id'] = async (req, res, url, user, params) => {
  if (!canManagePosts(user)) {
    sendError(res, 403, '需要编辑或管理员权限');
    return;
  }
  const post = store.findPostById(params.id);
  if (!post) {
    sendError(res, 404, '文章不存在');
    return;
  }
  const body = await readJson(req);
  const fields = validatePostFields(body);
  store.updatePost(post, fields);
  sendJson(res, 200, { post: Object.assign(postSummary(post, store.listUsers()), { content: post.content }) });
};

api['DELETE /api/posts/:id'] = async (req, res, url, user, params) => {
  if (!user) {
    sendError(res, 401, '请先登录');
    return;
  }
  const post = store.findPostById(params.id);
  if (!post) {
    sendError(res, 404, '文章不存在');
    return;
  }
  const isOwner = post.authorId === user.id && user.role === 'editor';
  if (user.role !== 'admin' && !isOwner) {
    sendError(res, 403, '只能删除自己的文章（管理员可删除任意文章）');
    return;
  }
  store.deletePost(params.id);
  sendJson(res, 200, { ok: true });
};

api['POST /api/preview'] = async (req, res, url, user) => {
  if (!canManagePosts(user)) {
    sendError(res, 403, '需要编辑或管理员权限');
    return;
  }
  const body = await readJson(req);
  const { renderMarkdown } = require('./md');
  sendJson(res, 200, { html: renderMarkdown(String(body.content || '').slice(0, 100 * 1024)) });
};

api['GET /api/stats'] = async (req, res, url, user) => {
  if (!canManagePosts(user)) {
    sendError(res, 403, '需要编辑或管理员权限');
    return;
  }
  const posts = store.listPosts();
  const stats = {
    posts: posts.length,
    published: posts.filter((p) => p.status === 'published').length,
    drafts: posts.filter((p) => p.status === 'draft').length,
    views: posts.reduce((s, p) => s + (p.views || 0), 0),
    users: store.listUsers().length,
  };
  const users = store.listUsers();
  const recent = posts
    .slice()
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 6)
    .map((p) => postSummary(p, users));
  sendJson(res, 200, { stats, recent });
};

// ---- users API (admin only) ----

function requireAdmin(user, res) {
  if (!user || user.role !== 'admin') {
    sendError(res, user ? 403 : 401, user ? '需要管理员权限' : '请先登录');
    return false;
  }
  return true;
}

api['GET /api/users'] = async (req, res, url, user) => {
  if (!requireAdmin(user, res)) return;
  const users = store.listUsers().map((u) => ({
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    role: u.role,
    disabled: !!u.disabled,
    createdAt: u.createdAt,
  }));
  sendJson(res, 200, { users, currentUserId: user.id });
};

api['POST /api/users'] = async (req, res, url, user) => {
  if (!requireAdmin(user, res)) return;
  const body = await readJson(req);
  const username = String(body.username || '').trim();
  if (!/^[a-zA-Z0-9_-]{2,32}$/.test(username)) throw badRequest('用户名只能包含字母、数字、下划线、中划线，长度 2-32');
  if (store.findUserByName(username)) throw badRequest('用户名已存在');
  const password = String(body.password || '');
  if (password.length < 6) throw badRequest('密码至少 6 位');
  const role = ['admin', 'editor', 'reader'].includes(body.role) ? body.role : 'reader';
  const created = store.createUser({ username, password, role, displayName: body.displayName });
  sendJson(res, 200, {
    user: { id: created.id, username: created.username, displayName: created.displayName, role: created.role, disabled: false, createdAt: created.createdAt },
  });
};

api['PUT /api/users/:id'] = async (req, res, url, user, params) => {
  if (!requireAdmin(user, res)) return;
  const target = store.findUserById(params.id);
  if (!target) {
    sendError(res, 404, '用户不存在');
    return;
  }
  const body = await readJson(req);
  const users = store.listUsers();

  if (body.role !== undefined) {
    if (!['admin', 'editor', 'reader'].includes(body.role)) throw badRequest('无效的角色');
    if (target.id === user.id && body.role !== 'admin') throw badRequest('不能降级自己的管理员角色');
    if (target.role === 'admin' && body.role !== 'admin' && !target.disabled && store.activeAdminCount() <= 1) {
      throw badRequest('至少需要保留一名管理员');
    }
    target.role = body.role;
  }
  if (body.disabled !== undefined) {
    const disabled = !!body.disabled;
    if (target.id === user.id && disabled) throw badRequest('不能停用自己的账号');
    if (disabled && target.role === 'admin' && store.activeAdminCount() <= 1) {
      throw badRequest('至少需要保留一名启用的管理员');
    }
    target.disabled = disabled;
  }
  if (body.displayName !== undefined) {
    const dn = String(body.displayName).trim();
    if (dn.length > 32) throw badRequest('昵称过长');
    target.displayName = dn || target.username;
  }
  if (body.password !== undefined && body.password !== '') {
    const password = String(body.password);
    if (password.length < 6) throw badRequest('密码至少 6 位');
    const crypto = require('crypto');
    target.salt = crypto.randomBytes(16).toString('hex');
    target.passwordHash = crypto.scryptSync(password, target.salt, 32).toString('hex');
  }
  store.save();
  sendJson(res, 200, {
    user: { id: target.id, username: target.username, displayName: target.displayName, role: target.role, disabled: !!target.disabled, createdAt: target.createdAt },
  });
};

api['DELETE /api/users/:id'] = async (req, res, url, user, params) => {
  if (!requireAdmin(user, res)) return;
  const target = store.findUserById(params.id);
  if (!target) {
    sendError(res, 404, '用户不存在');
    return;
  }
  if (target.id === user.id) throw badRequest('不能删除自己的账号');
  if (target.role === 'admin' && !target.disabled && store.activeAdminCount() <= 1) {
    throw badRequest('至少需要保留一名管理员');
  }
  store.deleteUser(params.id);
  sendJson(res, 200, { ok: true });
};

// ---- settings API (admin only) ----

api['GET /api/settings'] = async (req, res, url, user) => {
  if (!requireAdmin(user, res)) return;
  sendJson(res, 200, { settings: store.getSettings() });
};

api['PUT /api/settings'] = async (req, res, url, user) => {
  if (!requireAdmin(user, res)) return;
  const body = await readJson(req);
  const patch = {};
  const strField = (key, max) => {
    if (body[key] !== undefined) patch[key] = String(body[key]).trim().slice(0, max);
  };
  strField('siteName', 40);
  strField('tagline', 80);
  strField('avatarEmoji', 8);
  strField('announcement', 120);
  strField('footerText', 80);
  strField('aboutTitle', 40);
  if (body.aboutContent !== undefined) patch.aboutContent = String(body.aboutContent).slice(0, 5000);
  if (body.accentColor !== undefined) {
    if (!/^#[0-9a-fA-F]{6}$/.test(body.accentColor)) throw badRequest('颜色格式错误，应为 #RRGGBB');
    patch.accentColor = body.accentColor.toLowerCase();
  }
  if (body.heroGradient !== undefined) {
    if (!['aurora', 'sunset', 'forest', 'ocean', 'mono'].includes(body.heroGradient)) throw badRequest('无效的横幅风格');
    patch.heroGradient = body.heroGradient;
  }
  if (patch.siteName === '') throw badRequest('站点名称不能为空');
  const settings = store.updateSettings(patch);
  sendJson(res, 200, { settings });
};

// ---------- page routes ----------

function authorsMap() {
  const map = {};
  for (const u of store.listUsers()) map[u.id] = u.displayName;
  return map;
}

function handleHome(req, res, url, user) {
  const settings = store.getSettings();
  const tag = (url.searchParams.get('tag') || '').trim();
  let page = parseInt(url.searchParams.get('page') || '1', 10) || 1;
  let posts = store.listPosts().filter((p) => p.status === 'published');
  if (tag) posts = posts.filter((p) => (p.tags || []).includes(tag));
  posts.sort((a, b) => (b.publishedAt || b.createdAt) - (a.publishedAt || a.createdAt));
  const total = posts.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  page = Math.min(page, totalPages);
  const slice = posts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  sendHtml(res, 200, views.homePage({ settings, user, posts: slice, authors: authorsMap(), page, totalPages, total, tag }));
}

function handlePost(req, res, url, user, id) {
  const settings = store.getSettings();
  const post = store.findPostById(id);
  if (!post || (post.status !== 'published' && !canManagePosts(user))) {
    sendHtml(res, 404, views.errorPage(settings, user, '404', '这篇文章不存在，或尚未发布。'));
    return;
  }
  const author = store.findUserById(post.authorId);
  if (post.status === 'published') store.incrementViews(post);
  sendHtml(res, 200, views.postPage({ settings, user, post, authorName: author ? author.displayName : '' }));
}

function handleLoginPage(req, res, url, user) {
  const settings = store.getSettings();
  if (user) {
    redirect(res, '/admin');
    return;
  }
  sendHtml(res, 200, views.loginPage({ settings, error: url.searchParams.get('error') || '', username: url.searchParams.get('username') || '' }));
}

async function handleLoginSubmit(req, res, url, user) {
  const settings = store.getSettings();
  if (user) {
    redirect(res, '/admin');
    return;
  }
  let body;
  try {
    body = await readBody(req);
  } catch (e) {
    body = '';
  }
  const params = new URLSearchParams(body);
  const username = params.get('username') || '';
  const password = params.get('password') || '';
  const found = store.findUserByName(username);
  if (!found || found.disabled || !store.verifyPassword(password, found.salt, found.passwordHash)) {
    redirect(res, '/login?error=' + encodeURIComponent('用户名或密码错误') + '&username=' + encodeURIComponent(username));
    return;
  }
  const token = store.createSession(found.id);
  const cookie = `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${7 * 24 * 3600}`;
  redirect(res, '/admin', { 'Set-Cookie': cookie });
}

function requireAdminPage(res, settings, user) {
  if (!user) {
    redirect(res, '/login');
    return false;
  }
  if (user.role !== 'admin') {
    sendHtml(res, 403, views.errorPage(settings, user, '403', '该页面需要管理员权限。'));
    return false;
  }
  return true;
}

function handleAdminPage(req, res, url, user, sub) {
  const settings = store.getSettings();
  if (!user) {
    redirect(res, '/login');
    return;
  }
  if (!canManagePosts(user)) {
    sendHtml(res, 403, views.errorPage(settings, user, '403', '后台管理需要编辑或管理员权限。'));
    return;
  }
  if (sub === '' || sub === '/') {
    sendHtml(res, 200, views.adminDashboard(settings, user));
    return;
  }
  if (sub === '/posts') {
    sendHtml(res, 200, views.adminPosts(settings, user));
    return;
  }
  const newMatch = sub.match(/^\/posts\/new$/);
  if (newMatch) {
    sendHtml(res, 200, views.adminPostEditor(settings, user, null));
    return;
  }
  const editMatch = sub.match(/^\/posts\/([a-zA-Z0-9_-]+)\/edit$/);
  if (editMatch) {
    const post = store.findPostById(editMatch[1]);
    if (!post) {
      sendHtml(res, 404, views.errorPage(settings, user, '404', '文章不存在。'));
      return;
    }
    sendHtml(res, 200, views.adminPostEditor(settings, user, post));
    return;
  }
  if (sub === '/users') {
    if (!requireAdminPage(res, settings, user)) return;
    sendHtml(res, 200, views.adminUsers(settings, user));
    return;
  }
  if (sub === '/settings') {
    if (!requireAdminPage(res, settings, user)) return;
    sendHtml(res, 200, views.adminSettings(settings, user));
    return;
  }
  sendHtml(res, 404, views.errorPage(settings, user, '404', '页面不存在。'));
}

// ---------- main dispatcher ----------

async function handle(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);
  const method = req.method.toUpperCase();
  const user = currentUser(req);

  // static files
  if (method === 'GET' && pathname.startsWith('/static/')) {
    serveStatic(req, res, pathname.slice('/static'.length));
    return;
  }
  if (method === 'GET' && (pathname === '/style.css' || pathname === '/admin.js')) {
    serveStatic(req, res, pathname);
    return;
  }

  // API
  if (pathname.startsWith('/api/')) {
    const apiPath = method + ' ' + pathname;
    // exact matches
    if (api[apiPath]) {
      try {
        await api[apiPath](req, res, url, user);
      } catch (e) {
        if (!res.writableEnded) sendError(res, e.status || 500, e.status ? e.message : '服务器内部错误');
        if (!e.status) console.error('[api]', apiPath, e);
      }
      return;
    }
    // parameterized: /api/posts/:id, /api/users/:id
    const postMatch = pathname.match(/^\/api\/posts\/([a-zA-Z0-9_-]+)$/);
    if (postMatch) {
      const key = method + ' /api/posts/:id';
      if (api[key]) {
        try {
          await api[key](req, res, url, user, { id: postMatch[1] });
        } catch (e) {
          if (!res.writableEnded) sendError(res, e.status || 500, e.status ? e.message : '服务器内部错误');
          if (!e.status) console.error('[api]', key, e);
        }
        return;
      }
    }
    const userMatch = pathname.match(/^\/api\/users\/([a-zA-Z0-9_-]+)$/);
    if (userMatch) {
      const key = method + ' /api/users/:id';
      if (api[key]) {
        try {
          await api[key](req, res, url, user, { id: userMatch[1] });
        } catch (e) {
          if (!res.writableEnded) sendError(res, e.status || 500, e.status ? e.message : '服务器内部错误');
          if (!e.status) console.error('[api]', key, e);
        }
        return;
      }
    }
    sendError(res, 404, '接口不存在');
    return;
  }

  // pages
  if (method === 'GET' || method === 'HEAD') {
    if (pathname === '/') {
      handleHome(req, res, url, user);
      return;
    }
    const postMatch = pathname.match(/^\/post\/([a-zA-Z0-9_-]+)$/);
    if (postMatch) {
      handlePost(req, res, url, user, postMatch[1]);
      return;
    }
    if (pathname === '/login' && method === 'GET') {
      handleLoginPage(req, res, url, user);
      return;
    }
    if (pathname === '/login' && method === 'POST') {
      await handleLoginSubmit(req, res, url, user);
      return;
    }
    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      handleAdminPage(req, res, url, user, pathname.slice('/admin'.length));
      return;
    }
    const settings = store.getSettings();
    sendHtml(res, 404, views.errorPage(settings, user, '404', '页面不存在。'));
    return;
  }

  sendError(res, 405, 'method not allowed');
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    console.error('[server] unhandled error:', e);
    if (!res.writableEnded) sendError(res, 500, '服务器内部错误');
  });
});

store.load();
server.listen(PORT, HOST, () => {
  console.log(`blog server listening on http://${HOST}:${PORT}`);
});
