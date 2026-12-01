'use strict';

/* Admin frontend logic — vanilla JS, no dependencies. */

(function () {
  var PAGE = window.__PAGE__ || { active: '', role: 'reader', data: null };

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtDate(ts) {
    if (!ts) return '—';
    var d = new Date(ts);
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function roleText(r) { return { admin: '管理员', editor: '编辑', reader: '读者' }[r] || r; }
  function statusText(s) { return s === 'published' ? '已发布' : '草稿'; }

  function toast(msg, isError) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast' + (isError ? ' toast-error' : '');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.className = 'toast hide'; }, 2600);
  }

  function api(method, url, body) {
    return fetch(url, {
      method: method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) throw new Error(data.error || ('请求失败 (' + res.status + ')'));
        return data;
      });
    });
  }

  // logout
  var logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', function () {
      api('POST', '/api/logout').then(function () { window.location.href = '/'; });
    });
  }

  /* ---------- dashboard ---------- */
  function loadDashboard() {
    var statsEl = document.getElementById('stats');
    var recentEl = document.getElementById('recentPosts');
    api('GET', '/api/stats').then(function (data) {
      var s = data.stats;
      statsEl.innerHTML = [
        statCard(s.posts, '文章总数'),
        statCard(s.published, '已发布'),
        statCard(s.drafts, '草稿箱'),
        statCard(s.views, '总阅读量'),
        statCard(s.users, '用户数'),
      ].join('');
      if (!data.recent.length) {
        recentEl.innerHTML = '<div class="loading">还没有文章，点击右上角新建吧。</div>';
        return;
      }
      recentEl.innerHTML = '<table class="table"><thead><tr><th>标题</th><th>状态</th><th>更新时间</th><th>阅读</th><th></th></tr></thead><tbody>' +
        data.recent.map(function (p) {
          return '<tr>' +
            '<td class="table-title">' + esc(p.title) + '</td>' +
            '<td><span class="status-pill status-' + p.status + '">' + statusText(p.status) + '</span></td>' +
            '<td>' + fmtDate(p.updatedAt) + '</td>' +
            '<td>' + p.views + '</td>' +
            '<td><div class="table-actions"><a class="btn btn-ghost" href="/admin/posts/' + p.id + '/edit">编辑</a></div></td>' +
            '</tr>';
        }).join('') + '</tbody></table>';
    }).catch(function (e) { statsEl.innerHTML = '<div class="loading">' + esc(e.message) + '</div>'; });
  }

  function statCard(num, label) {
    return '<div class="stat-card"><div class="stat-num">' + num + '</div><div class="stat-label">' + esc(label) + '</div></div>';
  }

  /* ---------- posts list ---------- */
  function loadPosts() {
    var tableEl = document.getElementById('postsTable');
    var search = document.getElementById('postSearch');
    var statusSel = document.getElementById('postStatusFilter');

    function fetchList() {
      var qs = 'status=' + encodeURIComponent(statusSel.value) + '&q=' + encodeURIComponent(search.value.trim());
      api('GET', '/api/posts?' + qs).then(function (data) {
        if (!data.posts.length) {
          tableEl.innerHTML = '<div class="loading">没有符合条件的文章。</div>';
          return;
        }
        tableEl.innerHTML = '<table class="table"><thead><tr><th>标题</th><th>状态</th><th>标签</th><th>更新时间</th><th>阅读</th><th>操作</th></tr></thead><tbody>' +
          data.posts.map(function (p) {
            return '<tr>' +
              '<td class="table-title">' + esc(p.title) + '</td>' +
              '<td><span class="status-pill status-' + p.status + '">' + statusText(p.status) + '</span></td>' +
              '<td>' + (p.tags || []).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join(' ') + '</td>' +
              '<td>' + fmtDate(p.updatedAt) + '</td>' +
              '<td>' + p.views + '</td>' +
              '<td><div class="table-actions">' +
                '<a class="btn btn-ghost" href="/post/' + p.id + '">查看</a>' +
                '<a class="btn btn-ghost" href="/admin/posts/' + p.id + '/edit">编辑</a>' +
                '<button class="btn btn-ghost" data-act="toggle" data-id="' + p.id + '" data-status="' + (p.status === 'published' ? 'draft' : 'published') + '">' + (p.status === 'published' ? '转草稿' : '发布') + '</button>' +
                '<button class="btn btn-danger" data-act="delete" data-id="' + p.id + '" data-title="' + esc(p.title) + '">删除</button>' +
              '</div></td>' +
              '</tr>';
          }).join('') + '</tbody></table>';
      }).catch(function (e) { tableEl.innerHTML = '<div class="loading">' + esc(e.message) + '</div>'; });
    }

    tableEl.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button[data-act]');
      if (!btn) return;
      var id = btn.getAttribute('data-id');
      var act = btn.getAttribute('data-act');
      if (act === 'toggle') {
        api('PUT', '/api/posts/' + id, { status: btn.getAttribute('data-status') })
          .then(function () { toast('状态已更新'); fetchList(); })
          .catch(function (e) { toast(e.message, true); });
      } else if (act === 'delete') {
        if (!window.confirm('确定删除「' + btn.getAttribute('data-title') + '」吗？此操作不可恢复。')) return;
        api('DELETE', '/api/posts/' + id)
          .then(function () { toast('已删除'); fetchList(); })
          .catch(function (e) { toast(e.message, true); });
      }
    });

    var timer = null;
    search.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(fetchList, 300);
    });
    statusSel.addEventListener('change', fetchList);
    fetchList();
  }

  /* ---------- post editor ---------- */
  function initEditor() {
    var post = PAGE.data;
    var fTitle = document.getElementById('fTitle');
    var fSummary = document.getElementById('fSummary');
    var fTags = document.getElementById('fTags');
    var fStatus = document.getElementById('fStatus');
    var fContent = document.getElementById('fContent');
    var previewPane = document.getElementById('previewPane');
    var charCount = document.getElementById('charCount');
    var saveDraft = document.getElementById('saveDraft');
    var savePublish = document.getElementById('savePublish');
    var deleteBtn = document.getElementById('deletePost');
    var tabs = document.querySelectorAll('.tab');

    if (post) {
      fTitle.value = post.title || '';
      fSummary.value = post.summary || '';
      fTags.value = (post.tags || []).join(', ');
      fStatus.value = post.status || 'draft';
      fContent.value = post.content || '';
      charCount.textContent = fContent.value.length + ' 字';
      if (deleteBtn) deleteBtn.classList.remove('hide');
    }

    fContent.addEventListener('input', function () {
      charCount.textContent = fContent.value.length + ' 字';
    });

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        tabs.forEach(function (t) { t.classList.remove('active'); });
        tab.classList.add('active');
        var mode = tab.getAttribute('data-tab');
        if (mode === 'preview') {
          fContent.classList.add('hide');
          previewPane.classList.remove('hide');
          previewPane.innerHTML = '<div class="loading">渲染中…</div>';
          api('POST', '/api/preview', { content: fContent.value }).then(function (data) {
            previewPane.innerHTML = data.html || '<p class="muted">（暂无内容）</p>';
          }).catch(function (e) { previewPane.innerHTML = '<p class="muted">' + esc(e.message) + '</p>'; });
        } else {
          fContent.classList.remove('hide');
          previewPane.classList.add('hide');
        }
      });
    });

    function save(status) {
      var title = fTitle.value.trim();
      if (!title) { toast('请填写标题', true); fTitle.focus(); return; }
      var body = {
        title: title,
        summary: fSummary.value.trim(),
        tags: fTags.value.split(/[,，]/).map(function (t) { return t.trim(); }).filter(Boolean),
        content: fContent.value,
        status: status || fStatus.value,
      };
      var req = post ? api('PUT', '/api/posts/' + post.id, body) : api('POST', '/api/posts', body);
      req.then(function (data) {
        toast('保存成功');
        if (!post) {
          window.location.href = '/admin/posts/' + data.post.id + '/edit';
        } else {
          post = data.post;
          fStatus.value = post.status;
          if (deleteBtn) deleteBtn.classList.remove('hide');
        }
      }).catch(function (e) { toast(e.message, true); });
    }

    saveDraft.addEventListener('click', function () { save('draft'); });
    savePublish.addEventListener('click', function () { save('published'); });
    if (deleteBtn) {
      deleteBtn.addEventListener('click', function () {
        if (!window.confirm('确定删除这篇文章吗？此操作不可恢复。')) return;
        api('DELETE', '/api/posts/' + post.id)
          .then(function () { window.location.href = '/admin/posts'; })
          .catch(function (e) { toast(e.message, true); });
      });
    }
  }

  /* ---------- users ---------- */
  function loadUsers() {
    var tableEl = document.getElementById('usersTable');
    var addForm = document.getElementById('addUserForm');

    function render(users, currentUserId) {
      tableEl.innerHTML = '<table class="table"><thead><tr><th>用户名</th><th>昵称</th><th>角色</th><th>状态</th><th>创建时间</th><th>操作</th></tr></thead><tbody>' +
        users.map(function (u) {
          var isSelf = u.id === currentUserId;
          var actions = '<select class="input" data-act="role" data-id="' + u.id + '" style="width:110px">' +
            ['admin', 'editor', 'reader'].map(function (r) {
              return '<option value="' + r + '"' + (u.role === r ? ' selected' : '') + '>' + roleText(r) + '</option>';
            }).join('') + '</select>' +
            '<button class="btn btn-ghost" data-act="pwd" data-id="' + u.id + '">改密</button>' +
            (u.disabled
              ? '<button class="btn btn-ghost" data-act="enable" data-id="' + u.id + '">启用</button>'
              : (!isSelf ? '<button class="btn btn-ghost" data-act="disable" data-id="' + u.id + '">停用</button>' : '')) +
            (!isSelf ? '<button class="btn btn-danger" data-act="delete" data-id="' + u.id + '" data-name="' + esc(u.username) + '">删除</button>' : '');
          return '<tr>' +
            '<td class="table-title">' + esc(u.username) + (isSelf ? ' <span class="muted">（我）</span>' : '') + '</td>' +
            '<td>' + esc(u.displayName) + '</td>' +
            '<td><span class="role-pill role-' + u.role + '">' + roleText(u.role) + '</span></td>' +
            '<td>' + (u.disabled ? '<span class="disabled-mark">已停用</span>' : '<span class="status-pill status-published">正常</span>') + '</td>' +
            '<td>' + fmtDate(u.createdAt) + '</td>' +
            '<td><div class="table-actions">' + actions + '</div></td>' +
            '</tr>';
        }).join('') + '</tbody></table>';
    }

    function fetchList() {
      api('GET', '/api/users').then(function (data) {
        render(data.users, data.currentUserId);
        tableEl._users = data.users;
      }).catch(function (e) { tableEl.innerHTML = '<div class="loading">' + esc(e.message) + '</div>'; });
    }

    addForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      api('POST', '/api/users', {
        username: document.getElementById('uUsername').value.trim(),
        displayName: document.getElementById('uDisplayName').value.trim(),
        password: document.getElementById('uPassword').value,
        role: document.getElementById('uRole').value,
      }).then(function () {
        toast('用户已添加');
        addForm.reset();
        fetchList();
      }).catch(function (e) { toast(e.message, true); });
    });

    tableEl.addEventListener('change', function (ev) {
      var sel = ev.target.closest('select[data-act="role"]');
      if (!sel) return;
      var id = sel.getAttribute('data-id');
      var users = tableEl._users || [];
      var target = users.find(function (u) { return u.id === id; });
      if (!target) return;
      if (!window.confirm('确定将「' + target.username + '」的角色改为「' + roleText(sel.value) + '」吗？')) {
        fetchList();
        return;
      }
      api('PUT', '/api/users/' + id, { role: sel.value })
        .then(function () { toast('角色已更新'); fetchList(); })
        .catch(function (e) { toast(e.message, true); fetchList(); });
    });

    tableEl.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button[data-act]');
      if (!btn) return;
      var id = btn.getAttribute('data-id');
      var act = btn.getAttribute('data-act');
      var users = tableEl._users || [];
      var target = users.find(function (u) { return u.id === id; });
      if (act === 'pwd') {
        var pwd = window.prompt('为「' + (target ? target.username : '') + '」设置新密码（至少 6 位）：');
        if (!pwd) return;
        api('PUT', '/api/users/' + id, { password: pwd })
          .then(function () { toast('密码已更新'); })
          .catch(function (e) { toast(e.message, true); });
      } else if (act === 'disable') {
        if (!window.confirm('确定停用该账号吗？停用后无法登录。')) return;
        api('PUT', '/api/users/' + id, { disabled: true })
          .then(function () { toast('已停用'); fetchList(); })
          .catch(function (e) { toast(e.message, true); });
      } else if (act === 'enable') {
        api('PUT', '/api/users/' + id, { disabled: false })
          .then(function () { toast('已启用'); fetchList(); })
          .catch(function (e) { toast(e.message, true); });
      } else if (act === 'delete') {
        if (!window.confirm('确定删除用户「' + btn.getAttribute('data-name') + '」吗？此操作不可恢复。')) return;
        api('DELETE', '/api/users/' + id)
          .then(function () { toast('已删除'); fetchList(); })
          .catch(function (e) { toast(e.message, true); });
      }
    });

    fetchList();
  }

  /* ---------- settings ---------- */
  var PRESET_COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6'];

  function initSettings() {
    var accentInput = document.getElementById('sAccent');
    var swatches = document.getElementById('colorSwatches');
    var gradientSel = document.getElementById('sGradient');
    var preview = document.getElementById('gradientPreview');
    var saveBtn = document.getElementById('saveSettings');

    // insert preset swatches before the custom color input
    PRESET_COLORS.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.style.background = c;
      b.setAttribute('data-color', c);
      if (c.toLowerCase() === accentInput.value.toLowerCase()) b.classList.add('active');
      swatches.insertBefore(b, accentInput);
      b.addEventListener('click', function () {
        accentInput.value = c;
        markActive();
        updatePreview();
      });
    });

    function markActive() {
      swatches.querySelectorAll('.swatch').forEach(function (s) {
        s.classList.toggle('active', s.getAttribute('data-color').toLowerCase() === accentInput.value.toLowerCase());
      });
    }

    function updatePreview() {
      var g = gradientSel.value;
      preview.className = 'hero hero--' + g + ' gradient-preview';
      var style = document.createElement('style');
      style.textContent = '.gradient-preview{--accent:' + accentInput.value + ';}';
      document.head.appendChild(style);
      // keep only the latest override
      var styles = document.head.querySelectorAll('style[data-preview]');
      styles.forEach(function (s) { s.remove(); });
      style.setAttribute('data-preview', '1');
      document.head.appendChild(style);
    }

    accentInput.addEventListener('input', function () {
      markActive();
      updatePreview();
    });
    gradientSel.addEventListener('change', updatePreview);
    updatePreview();

    saveBtn.addEventListener('click', function () {
      var body = {
        siteName: document.getElementById('sSiteName').value.trim(),
        tagline: document.getElementById('sTagline').value.trim(),
        avatarEmoji: document.getElementById('sAvatar').value.trim(),
        announcement: document.getElementById('sAnnouncement').value.trim(),
        footerText: document.getElementById('sFooter').value.trim(),
        aboutTitle: document.getElementById('sAboutTitle').value.trim(),
        aboutContent: document.getElementById('sAboutContent').value,
        accentColor: accentInput.value,
        heroGradient: gradientSel.value,
      };
      if (!body.siteName) { toast('站点名称不能为空', true); return; }
      saveBtn.disabled = true;
      api('PUT', '/api/settings', body).then(function () {
        toast('设置已保存，刷新页面生效');
        setTimeout(function () { window.location.reload(); }, 800);
      }).catch(function (e) {
        toast(e.message, true);
        saveBtn.disabled = false;
      });
    });
  }

  /* ---------- router ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    switch (PAGE.active) {
      case 'dashboard': loadDashboard(); break;
      case 'posts': loadPosts(); break;
      case 'editor': initEditor(); break;
      case 'users': loadUsers(); break;
      case 'settings': initSettings(); break;
    }
  });
})();
