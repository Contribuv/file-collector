/* ============================================================
   通用对话框组件（替代原生 alert / confirm / prompt）
   - FCDialog.alert(message, opts)        -> Promise<void>
   - FCDialog.confirm(message, opts)      -> Promise<boolean|'extra'>
   - FCDialog.prompt(message, opts)       -> Promise<string|null>
   - FCDialog.confirmSubmit(event, msg)   -> 表单 onsubmit 用的同步拦截器
   依赖：fc-dialog.css；主题跟随 html[data-theme="dark"]
   ============================================================ */
(function (global) {
    'use strict';

    var zSeed = 10000;

    var ICONS = {
        question: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.4-3 4.4"/><line x1="12" y1="17.5" x2="12.01" y2="17.5"/></svg>',
        danger: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
        warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
        info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
        success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>'
    };

    function make(tag, cls, text) {
        var el = document.createElement(tag);
        if (cls) el.className = cls;
        if (text !== undefined && text !== null) el.textContent = text;
        return el;
    }

    function openDialog(kind, message, opts) {
        opts = opts || {};
        return new Promise(function (resolve) {
            var lastFocus = document.activeElement;

            var overlay = make('div', 'fc-dialog-overlay');
            overlay.style.zIndex = String(++zSeed);
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');

            var card = make('div', 'fc-dialog-card');
            overlay.appendChild(card);

            // 图标（confirm 默认问号，danger 用警告；alert 默认信息；prompt 用问号）
            var iconType = opts.icon;
            if (!iconType) {
                if (kind === 'alert') iconType = 'info';
                else if (kind === 'prompt') iconType = 'question';
                else iconType = opts.danger ? 'danger' : 'question';
            }
            if (iconType !== 'none') {
                var icon = make('div', 'fc-dialog-icon fc-dialog-icon-' + iconType);
                icon.innerHTML = ICONS[iconType] || ICONS.info;
                card.appendChild(icon);
            }

            // 标题
            var title = opts.title;
            if (title === undefined) {
                title = kind === 'alert' ? '提示' : (kind === 'prompt' ? '请输入' : '确认操作');
            }
            if (title) {
                card.classList.add('fc-dialog-has-title');
                card.appendChild(make('h3', 'fc-dialog-title', title));
            }

            // 正文（textContent，保留换行由 CSS white-space: pre-line 处理）
            card.appendChild(make('p', 'fc-dialog-message', message == null ? '' : String(message)));

            // 输入框（prompt）
            var input = null;
            if (kind === 'prompt') {
                input = make('input', 'fc-dialog-input');
                input.type = 'text';
                input.value = opts.defaultValue == null ? '' : String(opts.defaultValue);
                if (opts.placeholder) input.placeholder = opts.placeholder;
                if (opts.maxlength) input.maxLength = opts.maxlength;
                card.appendChild(input);
            }

            // 按钮
            var actions = make('div', 'fc-dialog-actions');
            var okBtn, cancelBtn, extraBtn;

            if (opts.extraText) {
                extraBtn = make('button', 'fc-dialog-btn fc-dialog-btn-extra', opts.extraText);
                extraBtn.type = 'button';
                extraBtn.setAttribute('data-act', 'extra');
                actions.appendChild(extraBtn);
            }

            if (kind !== 'alert') {
                cancelBtn = make('button', 'fc-dialog-btn', opts.cancelText || '取消');
                cancelBtn.type = 'button';
                cancelBtn.setAttribute('data-act', 'cancel');
                actions.appendChild(cancelBtn);
            }

            okBtn = make('button',
                'fc-dialog-btn ' + (opts.danger ? 'fc-dialog-btn-danger' : 'fc-dialog-btn-primary'),
                opts.okText || '确定');
            okBtn.type = 'button';
            okBtn.setAttribute('data-act', 'ok');
            actions.appendChild(okBtn);
            card.appendChild(actions);

            var closed = false;
            function done(result) {
                if (closed) return;
                closed = true;
                document.removeEventListener('keydown', onKey, true);
                if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
                if (lastFocus && typeof lastFocus.focus === 'function') {
                    try { lastFocus.focus(); } catch (e) { /* ignore */ }
                }
                resolve(result);
            }

            function ok() {
                if (kind === 'prompt') {
                    done(input ? input.value : '');
                } else if (kind === 'confirm') {
                    done(true);
                } else {
                    done();
                }
            }

            function cancel() {
                if (kind === 'prompt') done(null);
                else if (kind === 'confirm') done(false);
                else done();
            }

            function onKey(e) {
                if (e.key === 'Escape') {
                    e.preventDefault();
                    cancel();
                } else if (e.key === 'Enter' && !e.isComposing) {
                    // 输入框内回车等同确定；其他场景回车也确认
                    e.preventDefault();
                    ok();
                }
            }

            overlay.addEventListener('click', function (e) {
                if (e.target === overlay) {
                    if (opts.maskClose !== false) cancel();
                    return;
                }
                var act = e.target && e.target.getAttribute && e.target.getAttribute('data-act');
                if (act === 'ok') ok();
                else if (act === 'cancel') cancel();
                else if (act === 'extra') done('extra');
            });

            // 输入框输入法组合状态下的回车不提交
            if (input) {
                input.addEventListener('keydown', function (e) {
                    if (e.key === 'Enter' && e.isComposing) e.stopPropagation();
                });
            }

            document.addEventListener('keydown', onKey, true);
            document.body.appendChild(overlay);

            // 焦点：prompt 聚焦输入框并选中默认值；否则聚焦确定按钮
            setTimeout(function () {
                if (input) {
                    input.focus();
                    try { input.select(); } catch (e) { /* ignore */ }
                } else {
                    try { okBtn.focus(); } catch (e) { /* ignore */ }
                }
            }, 0);
        });
    }

    var FCDialog = {};

    FCDialog.alert = function (message, opts) {
        return openDialog('alert', message, opts);
    };

    FCDialog.confirm = function (message, opts) {
        return openDialog('confirm', message, opts);
    };

    FCDialog.prompt = function (message, opts) {
        return openDialog('prompt', message, opts);
    };

    /**
     * 表单 onsubmit 拦截器：用法
     *   <form onsubmit="return FCDialog.confirmSubmit(event, '确定删除？')">
     * 确认后调用原生 form.submit() 提交（不会再次触发 onsubmit）。
     */
    FCDialog.confirmSubmit = function (event, message, opts) {
        if (event && event.preventDefault) event.preventDefault();
        var form = event && event.target;
        FCDialog.confirm(message, opts).then(function (ok) {
            if (!ok || !form || typeof form.submit !== 'function') return;
            // 防止表单内存在 name="submit" 的控件覆盖 submit 方法
            var submitter = form.querySelector('[name="submit"]');
            if (submitter) submitter.removeAttribute('name');
            form.submit();
        });
        return false;
    };

    global.FCDialog = FCDialog;
})(window);
