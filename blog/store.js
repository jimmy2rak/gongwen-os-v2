'use strict';

/**
 * Data store: JSON file persisted under ${TMPDIR:-/tmp}/personal-blog-data.
 * The packaged application directory is immutable at runtime, so all writes
 * go to the OS temporary root. Data is re-seeded when the file is missing.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(process.env.TMPDIR || '/tmp', 'personal-blog-data');
const DATA_FILE = path.join(DATA_DIR, 'data.json');

function newSalt() {
  return crypto.randomBytes(16).toString('hex');
}

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 32).toString('hex');
}

function verifyPassword(password, salt, expectedHash) {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(String(expectedHash), 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function newId(prefix) {
  return prefix + '_' + crypto.randomBytes(8).toString('hex');
}

function newToken() {
  return crypto.randomBytes(24).toString('hex');
}

function seedUsers() {
  const mk = (username, password, role, displayName) => {
    const salt = newSalt();
    return {
      id: newId('u'),
      username,
      salt,
      passwordHash: hashPassword(password, salt),
      role,
      displayName,
      disabled: false,
      createdAt: Date.now(),
    };
  };
  return [
    mk('admin', 'admin123', 'admin', '站长'),
    mk('editor', 'editor123', 'editor', '编辑小王'),
    mk('reader', 'reader123', 'reader', '读者小李'),
  ];
}

function seedPosts(adminId) {
  const t = Date.now();
  const day = 24 * 3600 * 1000;
  const posts = [
    {
      title: '你好，世界 —— 博客开张啦',
      summary: '新站开张！这里会记录我的技术笔记、生活感悟和一些有趣的小实验。',
      tags: ['随笔'],
      status: 'published',
      content: [
        '欢迎来到 **拾光集**，我的个人博客。这里是我在互联网上的一个小小自留地。',
        '',
        '## 这里会写些什么？',
        '',
        '- 技术笔记：前端、后端、工程化，踩坑与填坑记录',
        '- 生活随笔：读书、旅行、日常里的小确幸',
        '- 有趣的小实验：折腾各种新玩具的心得',
        '',
        '> 把日子写成诗，把代码写成歌。',
        '',
        '博客已经内置了完整的后台管理系统：登录后即可**发表文章**、管理分类与站点装潢。欢迎常来坐坐。',
      ].join('\n'),
      createdAt: t - 6 * day,
      updatedAt: t - 6 * day,
      publishedAt: t - 6 * day,
      views: 128,
      authorId: adminId,
    },
    {
      title: '用 Node.js 从零写一个博客系统',
      summary: '不借助任何框架，只用 Node.js 内置模块实现路由、模板渲染、会话与权限管理。',
      tags: ['技术', 'Node.js'],
      status: 'published',
      content: [
        '很多人以为搭建一个网站必须用重型框架，其实 **Node.js 内置的 http 模块**已经足够强大。这篇文章记录我用零依赖方式实现一个博客系统的过程。',
        '',
        '## 1. 路由与服务',
        '',
        '一个极简的服务器只需要几十行：',
        '',
        '```js',
        'const http = require("http");',
        'http.createServer((req, res) => {',
        '  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });',
        '  res.end("<h1>Hello Blog</h1>");',
        '}).listen(8000, "0.0.0.0");',
        '```',
        '',
        '## 2. 会话与认证',
        '',
        '会话管理用 `crypto.randomBytes` 生成随机 token，配合 **HttpOnly Cookie** 传递；密码散列使用内置的 `crypto.scryptSync`，无需任何第三方加密库。',
        '',
        '## 3. 权限设计',
        '',
        '- `admin`：全部权限，包括用户管理与站点设置',
        '- `editor`：文章的增删改查',
        '- `reader`：仅浏览',
        '',
        '零依赖的好处是部署极简：不需要远程安装任何 npm 包，构建产物即拿即用。',
      ].join('\n'),
      createdAt: t - 4 * day,
      updatedAt: t - 3 * day,
      publishedAt: t - 3 * day,
      views: 86,
      authorId: adminId,
    },
    {
      title: 'Markdown 写作速查手册',
      summary: '常用的 Markdown 语法都在这里：标题、列表、引用、代码块、图片与链接。',
      tags: ['技术', 'Markdown'],
      status: 'published',
      content: [
        '本站文章编辑器支持 **Markdown**，语法速查如下。',
        '',
        '## 标题与强调',
        '',
        '`# 一级标题`、`## 二级标题`，以此类推。',
        '',
        '**加粗**、*斜体*、~~删除线~~、`行内代码`。',
        '',
        '## 列表与引用',
        '',
        '- 无序列表项',
        '- 另一项',
        '',
        '1. 有序列表项',
        '2. 第二项',
        '',
        '> 这是一段引用文字。',
        '',
        '## 代码块',
        '',
        '```js',
        'console.log("Hello, Markdown!");',
        '```',
        '',
        '## 图片与链接',
        '',
        '[打开我的博客首页](/)',
        '',
        '分隔线用三个减号：',
        '',
        '---',
      ].join('\n'),
      createdAt: t - 2 * day,
      updatedAt: t - 2 * day,
      publishedAt: t - 2 * day,
      views: 43,
      authorId: adminId,
    },
    {
      title: '草稿：还未完成的思考',
      summary: '一些尚未整理成文的碎片想法，等它成熟的那天再发布。',
      tags: ['随笔'],
      status: 'draft',
      content: '（这是一篇草稿，只有登录后的编辑与站长可见。）',
      createdAt: t - 1 * day,
      updatedAt: t - 1 * day,
      publishedAt: null,
      views: 0,
      authorId: adminId,
    },
  ];
  return posts.map((p) => Object.assign({ id: newId('p') }, p));
}

const DEFAULT_SETTINGS = {
  siteName: '拾光集',
  tagline: '把日子写成诗，把代码写成歌。',
  avatarEmoji: '🌙',
  accentColor: '#6366f1',
  heroGradient: 'aurora',
  announcement: '欢迎来到我的小站，愿你在此拾起一段光阴。',
  aboutTitle: '关于我',
  aboutContent: '热爱技术，也热爱生活。白天写代码，晚上读书写字。\n\n这个小站记录了我的所思所得，欢迎常来坐坐。',
  footerText: '拾光集 · 用心记录每一天',
};

let data = null;

function save() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = DATA_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, DATA_FILE);
  } catch (e) {
    console.error('[store] save failed:', e.message);
  }
}

function pruneSessions() {
  const now = Date.now();
  let changed = false;
  for (const token of Object.keys(data.sessions)) {
    if (!data.sessions[token] || data.sessions[token].expiresAt < now) {
      delete data.sessions[token];
      changed = true;
    }
  }
  if (changed) save();
}

function load() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    }
  } catch (e) {
    console.error('[store] load failed, re-seeding:', e.message);
    data = null;
  }
  if (!data || typeof data !== 'object') data = {};
  if (!Array.isArray(data.users) || data.users.length === 0) data.users = seedUsers();
  if (!Array.isArray(data.posts)) data.posts = seedPosts(data.users[0].id);
  data.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
  if (!data.sessions || typeof data.sessions !== 'object') data.sessions = {};
  save();
  pruneSessions();
  console.log('[store] ready at', DATA_FILE);
}

// ---- sessions ----

function createSession(userId) {
  const token = newToken();
  data.sessions[token] = { userId, createdAt: Date.now(), expiresAt: Date.now() + 7 * 24 * 3600 * 1000 };
  save();
  return token;
}

function getSessionUser(token) {
  if (!token) return null;
  const s = data.sessions[String(token)];
  if (!s || s.expiresAt < Date.now()) return null;
  const user = data.users.find((u) => u.id === s.userId);
  if (!user || user.disabled) return null;
  return user;
}

function destroySession(token) {
  if (token && data.sessions[token]) {
    delete data.sessions[token];
    save();
  }
}

// ---- users ----

function listUsers() {
  return data.users;
}

function findUserById(id) {
  return data.users.find((u) => u.id === id) || null;
}

function findUserByName(username) {
  const name = String(username || '').trim().toLowerCase();
  return data.users.find((u) => u.username.toLowerCase() === name) || null;
}

function createUser({ username, password, role, displayName }) {
  const salt = newSalt();
  const user = {
    id: newId('u'),
    username: String(username).trim(),
    salt,
    passwordHash: hashPassword(password, salt),
    role,
    displayName: String(displayName || '').trim() || String(username).trim(),
    disabled: false,
    createdAt: Date.now(),
  };
  data.users.push(user);
  save();
  return user;
}

function activeAdminCount() {
  return data.users.filter((u) => u.role === 'admin' && !u.disabled).length;
}

function deleteUser(id) {
  const idx = data.users.findIndex((u) => u.id === id);
  if (idx === -1) return null;
  const [removed] = data.users.splice(idx, 1);
  save();
  return removed;
}

// ---- posts ----

function listPosts() {
  return data.posts;
}

function findPostById(id) {
  return data.posts.find((p) => p.id === id) || null;
}

function createPost(fields, authorId) {
  const now = Date.now();
  const post = {
    id: newId('p'),
    title: String(fields.title || '无题').trim(),
    summary: String(fields.summary || '').trim(),
    tags: Array.isArray(fields.tags) ? fields.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6) : [],
    content: String(fields.content || ''),
    status: fields.status === 'published' ? 'published' : 'draft',
    authorId,
    createdAt: now,
    updatedAt: now,
    publishedAt: fields.status === 'published' ? now : null,
    views: 0,
  };
  data.posts.unshift(post);
  save();
  return post;
}

function updatePost(post, fields) {
  if (fields.title !== undefined) post.title = String(fields.title).trim() || post.title;
  if (fields.summary !== undefined) post.summary = String(fields.summary).trim();
  if (fields.tags !== undefined) {
    post.tags = Array.isArray(fields.tags) ? fields.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6) : [];
  }
  if (fields.content !== undefined) post.content = String(fields.content);
  if (fields.status !== undefined) {
    const next = fields.status === 'published' ? 'published' : 'draft';
    if (next !== post.status) {
      post.status = next;
      if (next === 'published' && !post.publishedAt) post.publishedAt = Date.now();
    }
  }
  post.updatedAt = Date.now();
  save();
  return post;
}

function deletePost(id) {
  const idx = data.posts.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  const [removed] = data.posts.splice(idx, 1);
  save();
  return removed;
}

function incrementViews(post) {
  post.views = (post.views || 0) + 1;
  save();
}

// ---- settings ----

function getSettings() {
  return data.settings;
}

function updateSettings(patch) {
  data.settings = Object.assign({}, data.settings, patch);
  save();
  return data.settings;
}

module.exports = {
  load,
  save,
  verifyPassword,
  createSession,
  getSessionUser,
  destroySession,
  listUsers,
  findUserById,
  findUserByName,
  createUser,
  activeAdminCount,
  deleteUser,
  listPosts,
  findPostById,
  createPost,
  updatePost,
  deletePost,
  incrementViews,
  getSettings,
  updateSettings,
};
