'use strict';

const { renderMarkdown, escapeHtml: esc } = require('./md');

const SHANGHAI_TZ = 'Asia/Shanghai';

function fmtDate(ts, withTime = true) {
  if (!ts) return '—';
  const d = new Date(ts);
  const opts = {
    timeZone: SHANGHAI_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  };
  if (withTime) {
    opts.hour = '2-digit';
    opts.minute = '2-digit';
    opts.hour12 = false;
  }
  return new Intl.DateTimeFormat('zh-CN', opts).format(d).replace(/\//g, '-');
}

function roleText(role) {
  return { admin: '管理员', editor: '编辑', reader: '读者' }[role] || role;
}

function statusText(status) {
  return status === 'published' ? '已发布' : '草稿';
}

function safeAccent(color) {
  return /^#[0-9a-fA-F]{6}$/.test(String(color || '')) ? String(color) : '#6366f1';
}

function safeGradient(g) {
  return ['aurora', 'sunset', 'forest', 'ocean', 'mono'].includes(g) ? g : 'aurora';
}

const GRADIENT_OPTIONS = [
  { value: 'aurora', label: '极光' },
  { value: 'sunset', label: '暮色' },
  { value: 'forest', label: '森林' },
  { value: 'ocean', label: '海洋' },
  { value: 'mono', label: '素白' },
];

function head(settings, title) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title || settings.siteName)}</title>
<meta name="description" content="${esc(settings.tagline)}">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(
    `<text xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${String(settings.avatarEmoji || '🌙')}</text>`
  )}">
<link rel="stylesheet" href="/style.css">
<style>:root{--accent:${safeAccent(settings.accentColor)};}</style>
</head>`;
}

function nav(settings, user, active) {
  const link = (href, label, key) =>
    `<a href="${href}" class="${active === key ? 'active' : ''}">${label}</a>`;
  const right = user
    ? `<div class="nav-right">
        <a href="/admin" class="nav-btn">后台管理</a>
        <span class="nav-user">${esc(user.displayName)}<i>${roleText(user.role)}</i></span>
      </div>`
    : `<div class="nav-right"><a href="/login" class="nav-btn nav-btn-primary">登录</a></div>`;
  return `<header class="site-nav">
  <div class="container nav-inner">
    <a class="brand" href="/"><span class="brand-emoji">${esc(settings.avatarEmoji)}</span>${esc(settings.siteName)}</a>
    <nav class="nav-links">
      ${link('/', '首页', 'home')}
      ${link('/#about', '关于', 'about')}
    </nav>
    ${right}
  </div>
</header>`;
}

function footer(settings) {
  return `<footer class="site-footer"><div class="container">
  <p>${esc(settings.footerText)}</p>
  <p class="footer-sub">由 Node.js 驱动的个人博客</p>
</div></footer>`;
}

function postCard(p, authorName) {
  const tags = (p.tags || [])
    .map((t) => `<a class="tag" href="/?tag=${encodeURIComponent(t)}">${esc(t)}</a>`)
    .join('');
  return `<article class="post-card">
  <div class="post-card-head">
    <h2 class="post-card-title"><a href="/post/${p.id}">${esc(p.title)}</a></h2>
    ${p.status === 'draft' ? '<span class="badge badge-draft">草稿</span>' : ''}
  </div>
  <div class="post-card-meta">
    <span>${fmtDate(p.publishedAt || p.createdAt, false)}</span>
    <span class="dot">·</span>
    <span>${esc(authorName || '')}</span>
    <span class="dot">·</span>
    <span>${p.views || 0} 次阅读</span>
  </div>
  <p class="post-card-summary">${esc(p.summary || (p.content || '').slice(0, 80))}</p>
  <div class="post-card-foot">${tags}<a class="read-more" href="/post/${p.id}">阅读全文 →</a></div>
</article>`;
}

function homePage({ settings, user, posts, authors, page, totalPages, total, tag }) {
  const authorName = (id) => (authors[id] ? authors[id] : '');
  const cards = posts.length
    ? posts.map((p) => postCard(p, authorName(p.authorId))).join('\n')
    : '<div class="empty">还没有文章，登录后台发布第一篇吧。</div>';
  const pager = [];
  if (totalPages > 1) {
    for (let i = 1; i <= totalPages; i++) {
      pager.push(
        `<a class="page-num ${i === page ? 'current' : ''}" href="/?page=${i}${tag ? '&tag=' + encodeURIComponent(tag) : ''}">${i}</a>`
      );
    }
  }
  const tagBar = tag
    ? `<div class="tag-filter">标签筛选：<span class="tag tag-active">${esc(tag)}</span><a class="tag tag-clear" href="/">清除</a></div>`
    : '';
  return `<!DOCTYPE html>
<html lang="zh-CN">
${head(settings, settings.siteName)}
<body class="theme-public">
${nav(settings, user, 'home')}
<main>
  <section class="hero hero--${safeGradient(settings.heroGradient)}">
    <div class="container hero-inner">
      <div class="hero-avatar">${esc(settings.avatarEmoji)}</div>
      <h1 class="hero-title">${esc(settings.siteName)}</h1>
      <p class="hero-tagline">${esc(settings.tagline)}</p>
      ${settings.announcement ? `<p class="hero-announce">📌 ${esc(settings.announcement)}</p>` : ''}
      <div class="hero-actions">
        <a class="btn btn-primary" href="#posts">浏览文章</a>
        <a class="btn btn-ghost" href="/login">管理后台</a>
      </div>
    </div>
  </section>
  <div class="container main-grid">
    <section id="posts" class="posts-col">
      <div class="section-head"><h2>最新文章</h2><span class="section-sub">共 ${total} 篇</span></div>
      ${tagBar}
      ${cards}
      ${pager.length ? `<nav class="pager">${pager.join('')}</nav>` : ''}
    </section>
    <aside class="side-col">
      <section id="about" class="side-card">
        <h3>${esc(settings.aboutTitle || '关于我')}</h3>
        <div class="about-content">${renderMarkdown(settings.aboutContent)}</div>
      </section>
      <section class="side-card">
        <h3>热门文章</h3>
        <ol class="hot-list">${posts.slice(0, 5).map((p) => `<li><a href="/post/${p.id}">${esc(p.title)}</a></li>`).join('')}</ol>
      </section>
    </aside>
  </div>
</main>
${footer(settings)}
</body>
</html>`;
}

function postPage({ settings, user, post, authorName }) {
  const html = renderMarkdown(post.content);
  const tags = (post.tags || []).map((t) => `<a class="tag" href="/?tag=${encodeURIComponent(t)}">${esc(t)}</a>`).join('');
  return `<!DOCTYPE html>
<html lang="zh-CN">
${head(settings, post.title + ' | ' + settings.siteName)}
<body class="theme-public">
${nav(settings, user, '')}
<main class="container article-wrap">
  <article class="article">
    <header class="article-head">
      ${post.status === 'draft' && user ? '<span class="badge badge-draft">草稿预览</span>' : ''}
      <h1 class="article-title">${esc(post.title)}</h1>
      <div class="article-meta">
        <span>${esc(authorName)}</span><span class="dot">·</span>
        <span>${fmtDate(post.publishedAt || post.createdAt)}</span><span class="dot">·</span>
        <span>${post.views || 0} 次阅读</span>
      </div>
      ${tags ? `<div class="article-tags">${tags}</div>` : ''}
    </header>
    <div class="article-content md-body">${html}</div>
    <footer class="article-foot">
      ${user ? `<a class="btn btn-ghost" href="/admin/posts/${post.id}/edit">编辑此文</a>` : ''}
      <a class="btn btn-ghost" href="/">← 返回首页</a>
    </footer>
  </article>
</main>
${footer(settings)}
</body>
</html>`;
}

function loginPage({ settings, error, username }) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
${head(settings, '登录 | ' + settings.siteName)}
<body class="theme-public login-body">
<main class="login-wrap">
  <div class="login-card">
    <div class="login-brand"><span class="hero-avatar">${esc(settings.avatarEmoji)}</span><h1>${esc(settings.siteName)}</h1></div>
    <p class="login-sub">${esc(settings.tagline)}</p>
    ${error ? `<div class="alert alert-error">${esc(error)}</div>` : ''}
    <form method="post" action="/login" class="login-form">
      <label class="field"><span>用户名</span>
        <input name="username" value="${esc(username || '')}" required autocomplete="username" placeholder="请输入用户名">
      </label>
      <label class="field"><span>密码</span>
        <input name="password" type="password" required autocomplete="current-password" placeholder="请输入密码">
      </label>
      <button class="btn btn-primary btn-block" type="submit">登 录</button>
    </form>
    <p class="login-back"><a href="/">← 返回首页</a></p>
  </div>
</main>
</body>
</html>`;
}

// ---------- Admin ----------

function adminShell({ settings, user, active, pageKey, pageData, contentHtml, scriptExtra }) {
  const item = (href, key, icon, label, cls) =>
    `<a href="${href}" class="side-item ${active === key ? 'active' : ''} ${cls || ''}"><span class="side-icon">${icon}</span>${label}</a>`;
  const isAdmin = user.role === 'admin';
  return `<!DOCTYPE html>
<html lang="zh-CN">
${head(settings, '后台管理 | ' + settings.siteName)}
<body class="theme-admin">
<div class="admin-layout">
  <aside class="admin-side">
    <div class="admin-side-brand"><span>${esc(settings.avatarEmoji)}</span><b>${esc(settings.siteName)}</b></div>
    <nav class="admin-nav">
      ${item('/admin', 'dashboard', '📊', '概览')}
      ${item('/admin/posts', 'posts', '📝', '文章管理')}
      ${isAdmin ? item('/admin/users', 'users', '👥', '用户管理') : ''}
      ${isAdmin ? item('/admin/settings', 'settings', '🎨', '站点装潢') : ''}
    </nav>
    <div class="admin-side-foot">
      <div class="admin-me"><b>${esc(user.displayName)}</b><i>${roleText(user.role)}</i></div>
      <button class="btn btn-ghost btn-sm" id="logoutBtn">退出登录</button>
    </div>
  </aside>
  <main class="admin-main">
    ${contentHtml}
  </main>
</div>
<script>window.__PAGE__ = ${JSON.stringify({ active: pageKey || active, role: user.role, data: pageData || null })};</script>
<script src="/admin.js"></script>
${scriptExtra || ''}
</body>
</html>`;
}

function adminDashboard(settings, user) {
  return adminShell({
    settings,
    user,
    active: 'dashboard',
    contentHtml: `<div class="admin-page">
  <div class="admin-page-head"><h1>概览</h1><p>欢迎回来，${esc(user.displayName)}</p></div>
  <div id="stats" class="stats-grid"><div class="loading">加载中…</div></div>
  <div class="admin-card">
    <div class="admin-card-head"><h2>最近文章</h2><a class="btn btn-primary btn-sm" href="/admin/posts/new">+ 新建文章</a></div>
    <div id="recentPosts" class="table-wrap"><div class="loading">加载中…</div></div>
  </div>
</div>`,
  });
}

function adminPosts(settings, user) {
  return adminShell({
    settings,
    user,
    active: 'posts',
    contentHtml: `<div class="admin-page">
  <div class="admin-page-head">
    <h1>文章管理</h1>
    <div class="admin-page-actions">
      <input id="postSearch" class="input" type="search" placeholder="搜索标题…">
      <select id="postStatusFilter" class="input">
        <option value="all">全部状态</option>
        <option value="published">已发布</option>
        <option value="draft">草稿</option>
      </select>
      <a class="btn btn-primary" href="/admin/posts/new">+ 新建文章</a>
    </div>
  </div>
  <div class="admin-card"><div id="postsTable" class="table-wrap"><div class="loading">加载中…</div></div></div>
</div>`,
  });
}

function adminPostEditor(settings, user, post) {
  return adminShell({
    settings,
    user,
    active: 'posts',
    pageKey: 'editor',
    pageData: post,
    contentHtml: `<div class="admin-page">
  <div class="admin-page-head">
    <h1>${post ? '编辑文章' : '新建文章'}</h1>
    <a class="btn btn-ghost btn-sm" href="/admin/posts">← 返回列表</a>
  </div>
  <div class="editor-grid">
    <div class="admin-card editor-form">
      <label class="field"><span>标题</span><input id="fTitle" class="input" placeholder="文章标题"></label>
      <label class="field"><span>摘要</span><textarea id="fSummary" class="input" rows="2" placeholder="显示在文章列表中的简短摘要"></textarea></label>
      <label class="field"><span>标签（用逗号分隔，最多 6 个）</span><input id="fTags" class="input" placeholder="技术, 生活"></label>
      <div class="field-row">
        <label class="field"><span>状态</span>
          <select id="fStatus" class="input"><option value="draft">草稿</option><option value="published">发布</option></select>
        </label>
        <div class="field-btns">
          <button id="saveDraft" class="btn btn-ghost">存为草稿</button>
          <button id="savePublish" class="btn btn-primary">保存并发布</button>
          <button id="deletePost" class="btn btn-danger btn-sm hide">删除</button>
        </div>
      </div>
    </div>
    <div class="admin-card editor-md">
      <div class="editor-tabs"><button class="tab active" data-tab="write">编辑</button><button class="tab" data-tab="preview">预览</button></div>
      <textarea id="fContent" class="editor-textarea" placeholder="支持 Markdown 语法…"></textarea>
      <div id="previewPane" class="md-body editor-preview hide"></div>
      <div class="editor-foot"><span id="charCount" class="muted">0 字</span></div>
    </div>
  </div>
  <div id="toast" class="toast hide"></div>
</div>`,
  });
}

function adminUsers(settings, user) {
  return adminShell({
    settings,
    user,
    active: 'users',
    contentHtml: `<div class="admin-page">
  <div class="admin-page-head"><h1>用户管理</h1><p>管理博客账号与角色权限</p></div>
  <div class="admin-card">
    <div class="admin-card-head"><h2>添加用户</h2></div>
    <form id="addUserForm" class="inline-form">
      <input id="uUsername" class="input" placeholder="用户名（登录用）" required>
      <input id="uDisplayName" class="input" placeholder="昵称">
      <input id="uPassword" class="input" type="text" placeholder="初始密码" required minlength="6">
      <select id="uRole" class="input">
        <option value="reader">读者（仅浏览）</option>
        <option value="editor">编辑（管理文章）</option>
        <option value="admin">管理员（全部权限）</option>
      </select>
      <button class="btn btn-primary" type="submit">添加</button>
    </form>
  </div>
  <div class="admin-card"><div class="admin-card-head"><h2>用户列表</h2></div>
    <div id="usersTable" class="table-wrap"><div class="loading">加载中…</div></div>
  </div>
  <div id="toast" class="toast hide"></div>
</div>`,
  });
}

function adminSettings(settings, user) {
  const gradientOptions = GRADIENT_OPTIONS.map(
    (g) => `<option value="${g.value}" ${settings.heroGradient === g.value ? 'selected' : ''}>${g.label}</option>`
  ).join('');
  return adminShell({
    settings,
    user,
    active: 'settings',
    contentHtml: `<div class="admin-page">
  <div class="admin-page-head"><h1>站点装潢</h1><p>定制博客的门面：名称、配色、横幅与关于页</p></div>
  <div class="settings-grid">
    <div class="admin-card">
      <div class="admin-card-head"><h2>基本信息</h2></div>
      <label class="field"><span>站点名称</span><input id="sSiteName" class="input" value="${esc(settings.siteName)}"></label>
      <label class="field"><span>一句话签名</span><input id="sTagline" class="input" value="${esc(settings.tagline)}"></label>
      <label class="field"><span>头像 Emoji</span><input id="sAvatar" class="input input-emoji" value="${esc(settings.avatarEmoji)}" maxlength="8"></label>
      <label class="field"><span>首页公告</span><input id="sAnnouncement" class="input" value="${esc(settings.announcement || '')}"></label>
      <label class="field"><span>页脚文字</span><input id="sFooter" class="input" value="${esc(settings.footerText || '')}"></label>
    </div>
    <div class="admin-card">
      <div class="admin-card-head"><h2>配色与横幅</h2></div>
      <div class="field"><span>主题色</span><div id="colorSwatches" class="swatches">
        <input type="color" id="sAccent" value="${safeAccent(settings.accentColor)}" class="color-input" title="自定义颜色">
      </div></div>
      <label class="field"><span>横幅风格</span><select id="sGradient" class="input">${gradientOptions}</select></label>
      <div id="gradientPreview" class="hero hero--${safeGradient(settings.heroGradient)} gradient-preview">
        <div class="hero-avatar">✨</div>
        <h2 class="hero-title">预览效果</h2>
        <p class="hero-tagline">换一组配色试试看</p>
      </div>
    </div>
    <div class="admin-card">
      <div class="admin-card-head"><h2>关于页</h2></div>
      <label class="field"><span>标题</span><input id="sAboutTitle" class="input" value="${esc(settings.aboutTitle || '')}"></label>
      <label class="field"><span>内容（支持 Markdown）</span><textarea id="sAboutContent" class="input" rows="6">${esc(settings.aboutContent || '')}</textarea></label>
    </div>
    <div class="admin-card settings-save">
      <button id="saveSettings" class="btn btn-primary btn-lg">保存设置</button>
      <span class="muted">保存后立即生效</span>
    </div>
  </div>
  <div id="toast" class="toast hide"></div>
</div>`,
  });
}

function errorPage(settings, user, code, message) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
${head(settings, code + ' | ' + settings.siteName)}
<body class="theme-public">
${nav(settings, user, '')}
<main class="container error-wrap">
  <h1 class="error-code">${code}</h1>
  <p class="error-msg">${esc(message)}</p>
  <a class="btn btn-primary" href="/">返回首页</a>
</main>
${footer(settings)}
</body>
</html>`;
}

module.exports = {
  fmtDate,
  roleText,
  statusText,
  homePage,
  postPage,
  loginPage,
  adminDashboard,
  adminPosts,
  adminPostEditor,
  adminUsers,
  adminSettings,
  errorPage,
};
