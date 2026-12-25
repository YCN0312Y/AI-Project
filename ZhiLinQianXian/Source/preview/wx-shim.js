(() => {
  const listeners = {start:[],move:[],end:[],cancel:[],wheel:[],hide:[],show:[],resize:[]}; let main;
  const pointers = new Map();
  const emit = (type, value) => listeners[type].forEach(fn => fn(value));
  let modal = null;
  // 使用页面内输入框，避免内嵌浏览器不显示原生 prompt 对话框。
  function showModal(options) {
    if (modal) return;
    const previousFocus = document.activeElement;
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;padding:16px;background:#08110cda;font-family:system-ui,"Microsoft YaHei",sans-serif;color:#e4e8d7';
    const form = document.createElement('form');
    form.setAttribute('role', 'dialog');form.setAttribute('aria-modal', 'true');form.setAttribute('aria-labelledby', 'commander-dialog-title');
    form.style.cssText = 'width:480px;max-width:100%;max-height:100%;overflow:auto;padding:24px;background:#1a251e;border:1px solid #b0c881;box-shadow:0 18px 70px #0008;box-sizing:border-box';
    const title = document.createElement('h2');title.id = 'commander-dialog-title';title.textContent = options.title || '提示';title.style.cssText = 'font-size:21px;margin:0 0 20px';
    form.appendChild(title);
    const input = document.createElement('input');
    input.type = 'text';input.setAttribute('aria-label', options.inputLabel || '指挥官名称');input.autocomplete = 'off';
    if(options.numberInput)input.inputMode='numeric';
    input.value = options.content || '';input.placeholder = options.placeholderText || '';
    input.style.cssText = 'display:block;box-sizing:border-box;width:100%;border:1px solid #758b60;border-radius:2px;background:#101813;color:#eef3e2;padding:12px;font:18px system-ui;outline-color:#b0c881';
    const error = document.createElement('p');error.id = 'commander-dialog-error';error.setAttribute('aria-live', 'polite');error.style.cssText = 'font-size:14px;min-height:20px;margin:10px 0 20px;color:#dfaa76';input.setAttribute('aria-describedby',error.id);
    if(options.editable)form.appendChild(input);
    else {const content=document.createElement('p');content.textContent=options.content||'';form.appendChild(content)}
    form.appendChild(error);
    const actions = document.createElement('div');actions.style.cssText = 'display:flex;gap:12px';
    const cancel = document.createElement('button');cancel.type='button';cancel.textContent='取消';
    const confirm = document.createElement('button');confirm.type='submit';confirm.textContent=options.confirmText || (options.editable?'保存名称':'确定');
    for(const button of [cancel,confirm])button.style.cssText='flex:1;min-height:46px;border:1px solid #758b60;border-radius:2px;color:#eef3e2;background:#29372b;font:600 16px system-ui;cursor:pointer';
    confirm.style.background='#546c3c';actions.append(cancel,confirm);form.appendChild(actions);overlay.appendChild(form);document.body.appendChild(overlay);modal=overlay;
    const finish = confirmed => {
      const content=input.value.trim();overlay.remove();modal=null;
      if(previousFocus?.isConnected)previousFocus.focus?.();
      const result={confirm:confirmed,cancel:!confirmed,content};options.success?.(result);options.complete?.(result);
    };
    cancel.addEventListener('click',()=>finish(false));
    form.addEventListener('submit',event=>{
      event.preventDefault();const value=input.value.trim();
      if(options.editable&&options.numberInput&&(!/^\d+$/.test(value)||!Number.isInteger(Number(value))||Number(value)<options.minValue||Number(value)>options.maxValue)){
        error.textContent=`${options.numberLabel||'人数'}必须为 ${options.minValue}—${options.maxValue} 之间的整数。`;input.setAttribute('aria-invalid','true');input.focus();return
      }
      if(options.editable&&options.numberInput&&Number.isFinite(options.maxAvailable)&&Number(value)>options.maxAvailable){
        error.textContent=`未编人员不足：需要 ${Number(value)} 人，当前仅有 ${options.maxAvailable} 人。`;input.setAttribute('aria-invalid','true');input.focus();return
      }
      if(options.editable&&(!value||Array.from(value).length>(options.maxLength||12))){error.textContent=!value?'请输入指挥官名称，不能只填写空格。':`名称最多 ${options.maxLength||12} 个字，请缩短后保存。`;input.setAttribute('aria-invalid','true');input.focus();return}
      finish(true);
    });
    input.addEventListener('input',()=>{error.textContent='';input.removeAttribute('aria-invalid')});
    overlay.addEventListener('keydown',event=>{
      if(event.isComposing&&event.key==='Enter'){event.preventDefault();return}
      if(event.key==='Escape'){event.preventDefault();finish(false)}
      if(event.key==='Tab'){
        const first=options.editable?input:cancel,last=confirm;
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
      }
    });
    if(options.editable){input.focus();input.select()}else confirm.focus();
  }
  function openSaveExport(options = {}) {
    if (modal) return;
    const previousFocus = document.activeElement;
    let current = options.code ? {code: String(options.code), json: String(options.json || ''), filename: String(options.filename || 'zhilinqianxian-save.json')} : null;
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;padding:16px;background:#08110cda;font-family:system-ui,"Microsoft YaHei",sans-serif;color:#e4e8d7';
    const form = document.createElement('form');
    form.setAttribute('role', 'dialog');form.setAttribute('aria-modal', 'true');form.setAttribute('aria-labelledby', 'save-export-title');
    form.style.cssText = 'width:540px;max-width:100%;max-height:100%;overflow:auto;padding:22px;background:#1a251e;border:1px solid #b0c881;box-shadow:0 18px 70px #0008;box-sizing:border-box';
    const title = document.createElement('h2');title.id = 'save-export-title';title.textContent = '导出加密存档';title.style.cssText = 'font-size:21px;margin:0 0 10px';
    const desc = document.createElement('p');desc.textContent = '请设置 4—32 位专属口令来加密本次存档。加密后他人无法直接查看或修改数据，换设备导入时必须输入同一口令。';desc.style.cssText = 'font-size:14px;line-height:1.5;margin:0 0 14px;color:#b8c3b2';

    const passLabel = document.createElement('label');passLabel.textContent = '设置存档口令（请牢记，忘记后无法解密）';passLabel.style.cssText = 'display:block;font-size:13px;color:#d6d4b2;margin:0 0 6px';
    const passRow = document.createElement('div');passRow.style.cssText = 'display:flex;gap:8px;margin:0 0 12px';
    const passInput = document.createElement('input');
    passInput.type = 'password';passInput.autocomplete = 'new-password';passInput.placeholder = '输入 4—32 位口令（字母、数字或汉字均可）';passInput.setAttribute('aria-label', '存档口令');
    passInput.style.cssText = 'flex:1;min-width:0;box-sizing:border-box;border:1px solid #758b60;border-radius:2px;background:#101813;color:#eef3e2;padding:10px 12px;font:16px system-ui;outline-color:#b0c881';
    const togglePass = document.createElement('button');togglePass.type = 'button';togglePass.textContent = '显示';
    togglePass.style.cssText = 'min-width:68px;min-height:42px;border:1px solid #758b60;border-radius:2px;color:#eef3e2;background:#29372b;font:600 14px system-ui;cursor:pointer';
    togglePass.addEventListener('click', () => {const show = passInput.type === 'password';passInput.type = show ? 'text' : 'password';togglePass.textContent = show ? '隐藏' : '显示'});
    const genBtn = document.createElement('button');genBtn.type = 'submit';genBtn.textContent = '生成加密存档';
    genBtn.style.cssText = 'min-height:42px;padding:0 14px;border:1px solid #8ea86b;border-radius:2px;color:#eef3e2;background:#546c3c;font:600 14px system-ui;cursor:pointer;white-space:nowrap';
    passRow.append(passInput, togglePass, genBtn);

    const resultBox = document.createElement('div');resultBox.style.display = current ? 'block' : 'none';
    const area = document.createElement('textarea');
    area.readOnly = true;area.rows = 4;area.spellcheck = false;area.value = current?.code || '';area.setAttribute('aria-label', '加密存档码');
    area.style.cssText = 'display:block;box-sizing:border-box;width:100%;resize:vertical;border:1px solid #758b60;border-radius:2px;background:#101813;color:#eef3e2;padding:10px;font:12.5px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace;word-break:break-all;outline-color:#b0c881';
    area.addEventListener('click', () => area.select());
    resultBox.appendChild(area);

    const status = document.createElement('p');status.setAttribute('aria-live', 'polite');status.style.cssText = 'font-size:14px;min-height:20px;margin:10px 0 14px;color:#b0c881';
    const actions = document.createElement('div');actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px';
    const copyBtn = document.createElement('button');copyBtn.type = 'button';copyBtn.textContent = '一键复制存档码';
    const downloadBtn = document.createElement('button');downloadBtn.type = 'button';downloadBtn.textContent = '下载加密 .json';
    const closeBtn = document.createElement('button');closeBtn.type = 'button';closeBtn.textContent = '关闭';
    for (const btn of [copyBtn, downloadBtn, closeBtn]) btn.style.cssText = 'flex:1 1 140px;min-height:44px;padding:0 12px;border:1px solid #758b60;border-radius:2px;color:#eef3e2;background:#29372b;font:600 15px system-ui;cursor:pointer';
    copyBtn.style.background = '#546c3c';downloadBtn.style.background = '#384c35';
    const syncExportButtons = () => {
      const ready = !!current;
      copyBtn.disabled = !ready;downloadBtn.disabled = !ready;
      copyBtn.style.opacity = ready ? '1' : '.45';downloadBtn.style.opacity = ready ? '1' : '.45';
      resultBox.style.display = ready ? 'block' : 'none';
    };
    syncExportButtons();
    const close = () => {overlay.remove();modal = null;if (previousFocus?.isConnected) previousFocus.focus?.()};
    passInput.addEventListener('input', () => {
      if (current) {current = null;area.value = '';syncExportButtons();status.style.color = '#d6d4b2';status.textContent = '口令已修改，请重新点击「生成加密存档」。'}
      else status.textContent = '';
    });
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (!options.onGenerate) return;
      const res = options.onGenerate(passInput.value);
      if (!res?.ok) {
        status.style.color = '#dfaa76';status.textContent = res?.message || '无法生成加密存档，请检查口令。';
        passInput.focus();return;
      }
      current = res;area.value = res.code;syncExportButtons();
      status.style.color = '#b0c881';status.textContent = '加密存档已生成！可一键复制存档码或下载加密 .json 文件。';
    });
    copyBtn.addEventListener('click', async () => {
      if (!current) return;
      let copied = false;
      try {if (navigator.clipboard?.writeText) {await navigator.clipboard.writeText(current.code);copied = true}} catch {}
      if (!copied) {
        try {area.focus();area.select();area.setSelectionRange(0, current.code.length);copied = document.execCommand('copy')} catch {}
      }
      status.style.color = copied ? '#b0c881' : '#dfaa76';
      status.textContent = copied ? '加密存档码已复制！导入时请使用刚才设置的口令。' : '浏览器限制自动复制，请长按上方输入框手动全选复制。';
    });
    downloadBtn.addEventListener('click', () => {
      if (!current) return;
      try {
        const blob = new Blob([current.json], {type: 'application/json;charset=utf-8'});
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');link.href = url;link.download = current.filename;
        document.body.appendChild(link);link.click();link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        status.style.color = '#b0c881';status.textContent = `已触发下载：${current.filename}`;
      } catch {
        status.style.color = '#dfaa76';status.textContent = '当前浏览器不支持直接下载文件，请使用「一键复制存档码」。';
      }
    });
    closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', e => {if (e.target === overlay) close()});
    overlay.addEventListener('keydown', e => {if (e.key === 'Escape') {e.preventDefault();close()}});
    actions.append(copyBtn, downloadBtn, closeBtn);
    form.append(title, desc, passLabel, passRow, resultBox, status, actions);overlay.appendChild(form);document.body.appendChild(overlay);modal = overlay;
    passInput.focus();
  }
  function openSaveImport(options = {}) {
    if (modal) return;
    const previousFocus = document.activeElement;
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;padding:16px;background:#08110cda;font-family:system-ui,"Microsoft YaHei",sans-serif;color:#e4e8d7';
    const form = document.createElement('form');
    form.setAttribute('role', 'dialog');form.setAttribute('aria-modal', 'true');form.setAttribute('aria-labelledby', 'save-import-title');
    form.style.cssText = 'width:540px;max-width:100%;max-height:100%;overflow:auto;padding:22px;background:#1a251e;border:1px solid #b0c881;box-shadow:0 18px 70px #0008;box-sizing:border-box';
    const title = document.createElement('h2');title.id = 'save-import-title';title.textContent = '导入存档';title.style.cssText = 'font-size:21px;margin:0 0 10px';
    const desc = document.createElement('p');desc.textContent = '粘贴另一台设备导出的存档码（ZLQX2:...）或选择 .json 存档文件，并输入导出时设置的口令。导入成功后将覆盖当前设备的进度。';desc.style.cssText = 'font-size:14px;line-height:1.5;margin:0 0 12px;color:#b8c3b2';
    const fileRow = document.createElement('div');fileRow.style.cssText = 'display:flex;align-items:center;gap:10px;margin:0 0 10px';
    const fileInput = document.createElement('input');fileInput.type = 'file';fileInput.accept = '.json,.txt,application/json,text/plain';fileInput.style.display = 'none';
    const fileBtn = document.createElement('button');fileBtn.type = 'button';fileBtn.textContent = '从 .json 文件读取';
    fileBtn.style.cssText = 'min-height:38px;padding:0 14px;border:1px solid #758b60;border-radius:2px;color:#eef3e2;background:#29372b;font:600 14px system-ui;cursor:pointer';
    const fileHint = document.createElement('span');fileHint.textContent = '也可直接在下方粘贴存档码';fileHint.style.cssText = 'font-size:13px;color:#93a18f';
    fileRow.append(fileBtn, fileHint, fileInput);
    const area = document.createElement('textarea');
    area.rows = 4;area.spellcheck = false;area.placeholder = '在此粘贴 ZLQX2:... 加密存档码或 .json 存档内容';area.setAttribute('aria-label', '存档码或 JSON 内容');
    area.style.cssText = 'display:block;box-sizing:border-box;width:100%;resize:vertical;border:1px solid #758b60;border-radius:2px;background:#101813;color:#eef3e2;padding:10px;font:12.5px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace;word-break:break-all;outline-color:#b0c881';

    const passLabel = document.createElement('label');passLabel.textContent = '存档口令（加密存档必填；旧版未加密存档可留空）';passLabel.style.cssText = 'display:block;font-size:13px;color:#d6d4b2;margin:12px 0 6px';
    const passRow = document.createElement('div');passRow.style.cssText = 'display:flex;gap:8px';
    const passInput = document.createElement('input');
    passInput.type = 'password';passInput.autocomplete = 'off';passInput.placeholder = '输入导出时设置的存档口令';passInput.setAttribute('aria-label', '存档口令');
    passInput.style.cssText = 'flex:1;min-width:0;box-sizing:border-box;border:1px solid #758b60;border-radius:2px;background:#101813;color:#eef3e2;padding:10px 12px;font:16px system-ui;outline-color:#b0c881';
    const togglePass = document.createElement('button');togglePass.type = 'button';togglePass.textContent = '显示';
    togglePass.style.cssText = 'min-width:68px;min-height:42px;border:1px solid #758b60;border-radius:2px;color:#eef3e2;background:#29372b;font:600 14px system-ui;cursor:pointer';
    togglePass.addEventListener('click', () => {const show = passInput.type === 'password';passInput.type = show ? 'text' : 'password';togglePass.textContent = show ? '隐藏' : '显示'});
    passRow.append(passInput, togglePass);

    const feedback = document.createElement('p');feedback.setAttribute('aria-live', 'polite');feedback.style.cssText = 'font-size:14px;min-height:20px;margin:10px 0 14px;color:#dfaa76';
    const actions = document.createElement('div');actions.style.cssText = 'display:flex;gap:12px';
    const cancel = document.createElement('button');cancel.type = 'button';cancel.textContent = '取消';
    const confirm = document.createElement('button');confirm.type = 'submit';confirm.textContent = '解密并导入';
    for (const btn of [cancel, confirm]) btn.style.cssText = 'flex:1;min-height:46px;border:1px solid #758b60;border-radius:2px;color:#eef3e2;background:#29372b;font:600 16px system-ui;cursor:pointer';
    confirm.style.background = '#546c3c';
    const close = () => {overlay.remove();modal = null;if (previousFocus?.isConnected) previousFocus.focus?.()};
    fileBtn.addEventListener('click', () => {fileInput.value = '';fileInput.click()});
    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        area.value = String(reader.result || '');
        feedback.style.color = '#b0c881';
        feedback.textContent = `已读取文件：${file.name}，请输入口令后点击「解密并导入」。`;
        passInput.focus();
      };
      reader.onerror = () => {
        feedback.style.color = '#dfaa76';
        feedback.textContent = '读取文件失败，请重试或直接粘贴存档码。';
      };
      reader.readAsText(file, 'utf-8');
    });
    area.addEventListener('input', () => {feedback.textContent = ''});
    passInput.addEventListener('input', () => {feedback.textContent = ''});
    cancel.addEventListener('click', close);
    overlay.addEventListener('click', e => {if (e.target === overlay) close()});
    overlay.addEventListener('keydown', e => {if (e.key === 'Escape') {e.preventDefault();close()}});
    form.addEventListener('submit', e => {
      e.preventDefault();
      const result = options.onImport?.(area.value, passInput.value);
      if (result?.ok) {close();return}
      feedback.style.color = '#dfaa76';
      feedback.textContent = result?.message || '导入失败，请检查存档内容和口令。';
      if (result?.needPassphrase || /口令/.test(feedback.textContent)) passInput.focus();
      else area.focus();
    });
    actions.append(cancel, confirm);
    form.append(title, desc, fileRow, area, passLabel, passRow, feedback, actions);overlay.appendChild(form);document.body.appendChild(overlay);modal = overlay;
    area.focus();
  }
  function openStartScreen(options = {}) {
    if (modal) return;
    const existing = options.existingSave || null;
    const overlay = document.createElement('div');
    overlay.setAttribute('role', 'dialog');overlay.setAttribute('aria-modal', 'true');overlay.setAttribute('aria-label', '指临前线主界面');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:30;overflow:auto;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;font-family:system-ui,"Microsoft YaHei",sans-serif;color:#eef2e3;background:radial-gradient(circle at 26% 32%,#263a2d 0%,#142019 56%,#0b120e 100%)';

    const gridBg = document.createElement('div');
    gridBg.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:.22;background-image:linear-gradient(to right,#5c7552 1px,transparent 1px),linear-gradient(to bottom,#5c7552 1px,transparent 1px);background-size:48px 48px';
    overlay.appendChild(gridBg);

    const shell = document.createElement('div');
    shell.style.cssText = 'position:relative;z-index:1;width:960px;max-width:100%;display:flex;flex-wrap:wrap;gap:22px;align-items:stretch';

    // 左侧：游戏标题与本机/新开局入口
    const left = document.createElement('section');
    left.style.cssText = 'flex:1 1 340px;display:flex;flex-direction:column;justify-content:space-between;padding:28px 26px;background:linear-gradient(160deg,#1a2820f2,#121c17f5);border:1px solid #6e855c;border-top:3px solid #d9b26f;box-shadow:0 22px 60px #0009;box-sizing:border-box';

    const brand = document.createElement('div');
    brand.innerHTML = '<div style="display:flex;align-items:center;gap:14px;margin-bottom:14px"><svg viewBox="0 0 48 48" width="46" height="46" aria-hidden="true"><path d="M24 3L41 10V23C41 34 33.5 41.5 24 45C14.5 41.5 7 34 7 23V10L24 3Z" fill="#2b3d2c" stroke="#d9b26f" stroke-width="2.5"/><path d="M24 12L27.4 19.6L35.6 20.4L29.4 25.8L31.2 33.8L24 29.5L16.8 33.8L18.6 25.8L12.4 20.4L20.6 19.6L24 12Z" fill="#d9b26f"/></svg><div><div style="font-size:12px;letter-spacing:3px;color:#d9b26f;font-weight:700">TACTICAL COMMAND</div><h1 style="margin:2px 0 0;font-size:36px;letter-spacing:6px;line-height:1.15;color:#f4f2e6">指临前线</h1></div></div><p style="margin:0 0 14px;font-size:14px;color:#b2c0ae;letter-spacing:1px">战区部署 · 兵团指挥 · 攻城掠地</p><span style="display:inline-block;padding:4px 10px;font-size:12px;font-weight:700;color:#d9b26f;background:#243326;border:1px solid #758b60;border-radius:2px">网页版本V1.0</span>';
    left.appendChild(brand);

    const leftActions = document.createElement('div');
    leftActions.style.cssText = 'display:flex;flex-direction:column;gap:12px;margin-top:24px';

    const close = () => {overlay.remove();modal = null};

    if (existing) {
      const saveCard = document.createElement('div');
      saveCard.style.cssText = 'padding:14px 16px;background:#111b15;border:1px solid #4d6246;border-left:3px solid #9dc076';
      const saveHead = document.createElement('div');saveHead.textContent = '本机已有存档';saveHead.style.cssText = 'font-size:12px;color:#9dc076;font-weight:700;margin-bottom:4px';
      const saveInfo = document.createElement('div');saveInfo.textContent = `${existing.name} · 兵力 ${Number(existing.troops || 0).toLocaleString()} 人 · 金币 ${Number(existing.coins || 0).toLocaleString()}`;saveInfo.style.cssText = 'font-size:15px;font-weight:600;color:#eef2e3';
      saveCard.append(saveHead, saveInfo);
      leftActions.appendChild(saveCard);

      const contBtn = document.createElement('button');contBtn.type = 'button';contBtn.textContent = '继续本机存档';
      contBtn.style.cssText = 'width:100%;min-height:48px;border:1px solid #9bb677;border-radius:2px;background:#546c3c;color:#f5f7ec;font:700 17px system-ui;cursor:pointer;letter-spacing:1px';
      contBtn.addEventListener('click', () => {close();options.onContinue?.()});
      leftActions.appendChild(contBtn);
    }

    const newBtn = document.createElement('button');newBtn.type = 'button';newBtn.textContent = '新的开始';
    newBtn.style.cssText = existing
      ? 'width:100%;min-height:46px;border:1px solid #8a6c42;border-radius:2px;background:#3a2d20;color:#f3dfc1;font:700 16px system-ui;cursor:pointer;letter-spacing:1px'
      : 'width:100%;min-height:52px;border:1px solid #d9b26f;border-radius:2px;background:linear-gradient(180deg,#648046,#496034);color:#f7f8ee;font:700 18px system-ui;cursor:pointer;letter-spacing:2px';

    const confirmBox = document.createElement('div');
    confirmBox.style.cssText = 'display:none;padding:12px;background:#2a1f19;border:1px solid #c78b52';
    const confirmTip = document.createElement('p');confirmTip.textContent = '开始新局将清空本机现有进度，确认重新开始？';confirmTip.style.cssText = 'margin:0 0 10px;font-size:13px;color:#f1cfa2';
    const confirmRow = document.createElement('div');confirmRow.style.cssText = 'display:flex;gap:8px';
    const yesNew = document.createElement('button');yesNew.type = 'button';yesNew.textContent = '确认新开局';
    const noNew = document.createElement('button');noNew.type = 'button';noNew.textContent = '取消';
    yesNew.style.cssText = 'flex:1;min-height:38px;border:1px solid #d49458;border-radius:2px;background:#8c4b27;color:#fff6e8;font:700 14px system-ui;cursor:pointer';
    noNew.style.cssText = 'flex:1;min-height:38px;border:1px solid #6b7d65;border-radius:2px;background:#26342a;color:#e5ebda;font:600 14px system-ui;cursor:pointer';
    yesNew.addEventListener('click', () => {close();options.onNewGame?.()});
    noNew.addEventListener('click', () => {confirmBox.style.display = 'none';newBtn.style.display = 'block'});
    confirmRow.append(noNew, yesNew);
    confirmBox.append(confirmTip, confirmRow);

    newBtn.addEventListener('click', () => {
      if (existing) {newBtn.style.display = 'none';confirmBox.style.display = 'block';return}
      close();options.onNewGame?.();
    });

    const newHint = document.createElement('p');
    newHint.textContent = existing ? '没有新存档时可继续本机进度，或点击「新的开始」重选根据地。' : '首次游玩或没有存档文件？点击上方「新的开始」直接选择根据地开局。';
    newHint.style.cssText = 'margin:2px 0 0;font-size:12.5px;line-height:1.5;color:#95a592';
    leftActions.append(newBtn, confirmBox, newHint);
    left.appendChild(leftActions);

    // 右侧：读取 .json 存档文件 + 输入密码
    const right = document.createElement('form');
    right.style.cssText = 'flex:1.25 1 420px;display:flex;flex-direction:column;padding:26px;background:linear-gradient(160deg,#1a261ff5,#131d17f7);border:1px solid #6e855c;border-top:3px solid #9dc076;box-shadow:0 22px 60px #0009;box-sizing:border-box';

    const rTitle = document.createElement('h2');rTitle.textContent = '导入存档继续游戏';rTitle.style.cssText = 'margin:0 0 6px;font-size:21px;color:#f4f2e6';
    const rSub = document.createElement('p');rSub.textContent = '选择之前导出的 .json 存档文件（或粘贴存档码）并输入密码即可接着玩。';rSub.style.cssText = 'margin:0 0 16px;font-size:13.5px;line-height:1.5;color:#b2c0ae';

    const dropZone = document.createElement('div');
    dropZone.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;margin:0 0 10px;background:#101914;border:1px dashed #758b60;border-radius:2px;cursor:pointer';
    const dropText = document.createElement('div');
    dropText.style.cssText = 'min-width:0;flex:1';
    const fileLabel = document.createElement('div');fileLabel.textContent = '点击选择 .json 存档文件（支持拖拽到此）';fileLabel.style.cssText = 'font-size:14px;font-weight:600;color:#dce5d3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
    const fileSub = document.createElement('div');fileSub.textContent = '支持指临前线加密存档 .json / .txt';fileSub.style.cssText = 'font-size:12px;color:#8c9d89;margin-top:2px';
    dropText.append(fileLabel, fileSub);
    const pickBtn = document.createElement('button');pickBtn.type = 'button';pickBtn.textContent = '选择文件';
    pickBtn.style.cssText = 'min-height:36px;padding:0 14px;border:1px solid #8ea86b;border-radius:2px;background:#2f422e;color:#eef3e2;font:600 14px system-ui;cursor:pointer;white-space:nowrap';
    const fileInput = document.createElement('input');fileInput.type = 'file';fileInput.accept = '.json,.txt,application/json,text/plain';fileInput.style.display = 'none';
    dropZone.append(dropText, pickBtn, fileInput);

    const area = document.createElement('textarea');
    area.rows = 3;area.spellcheck = false;area.placeholder = '选完 .json 文件后会自动填入，也可直接在此粘贴 ZLQX2:... 存档码';area.setAttribute('aria-label', '存档文件或存档码');
    area.style.cssText = 'display:block;box-sizing:border-box;width:100%;resize:vertical;border:1px solid #596d4e;border-radius:2px;background:#0e1611;color:#eef3e2;padding:10px;font:12.5px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace;word-break:break-all;outline-color:#b0c881';

    const passLabel = document.createElement('label');passLabel.textContent = '存档密码（导出时设置的口令）';passLabel.style.cssText = 'display:block;font-size:13px;color:#d6d4b2;margin:14px 0 6px;font-weight:600';
    const passRow = document.createElement('div');passRow.style.cssText = 'display:flex;gap:8px';
    const passInput = document.createElement('input');
    passInput.type = 'password';passInput.autocomplete = 'off';passInput.placeholder = '请输入存档密码（旧版未加密存档可留空）';passInput.setAttribute('aria-label', '存档密码');
    passInput.style.cssText = 'flex:1;min-width:0;box-sizing:border-box;border:1px solid #758b60;border-radius:2px;background:#0e1611;color:#eef3e2;padding:11px 12px;font:15px system-ui;outline-color:#b0c881';
    const togglePass = document.createElement('button');togglePass.type = 'button';togglePass.textContent = '显示';
    togglePass.style.cssText = 'min-width:66px;min-height:42px;border:1px solid #758b60;border-radius:2px;background:#26342a;color:#eef3e2;font:600 14px system-ui;cursor:pointer';
    togglePass.addEventListener('click', () => {const show = passInput.type === 'password';passInput.type = show ? 'text' : 'password';togglePass.textContent = show ? '隐藏' : '显示'});
    passRow.append(passInput, togglePass);

    const feedback = document.createElement('p');feedback.setAttribute('aria-live', 'polite');feedback.style.cssText = 'font-size:13.5px;min-height:20px;margin:10px 0 14px;color:#dfaa76';

    const submitBtn = document.createElement('button');submitBtn.type = 'submit';submitBtn.textContent = '验证密码并进入战场';
    submitBtn.style.cssText = 'width:100%;min-height:48px;margin-top:auto;border:1px solid #d9b26f;border-radius:2px;background:linear-gradient(180deg,#c59a55,#9d7538);color:#18140d;font:800 17px system-ui;cursor:pointer;letter-spacing:1px';

    const loadFile = file => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        area.value = String(reader.result || '');
        fileLabel.textContent = `✓ 已加载：${file.name}`;
        fileLabel.style.color = '#b0d484';
        fileSub.textContent = `文件大小 ${Math.max(1, Math.round(file.size / 1024))} KB · 请输入下方密码后进入`;
        feedback.style.color = '#b0c881';
        feedback.textContent = '存档文件已读取，请输入密码后点击「验证密码并进入战场」。';
        passInput.focus();
      };
      reader.onerror = () => {
        feedback.style.color = '#dfaa76';
        feedback.textContent = '读取文件失败，请重试或直接粘贴存档码。';
      };
      reader.readAsText(file, 'utf-8');
    };

    dropZone.addEventListener('click', () => {fileInput.value = '';fileInput.click()});
    pickBtn.addEventListener('click', e => {e.stopPropagation();fileInput.value = '';fileInput.click()});
    fileInput.addEventListener('change', () => loadFile(fileInput.files?.[0]));
    dropZone.addEventListener('dragover', e => {e.preventDefault();dropZone.style.borderColor = '#d9b26f';dropZone.style.background = '#18261d'});
    dropZone.addEventListener('dragleave', () => {dropZone.style.borderColor = '#758b60';dropZone.style.background = '#101914'});
    dropZone.addEventListener('drop', e => {
      e.preventDefault();dropZone.style.borderColor = '#758b60';dropZone.style.background = '#101914';
      loadFile(e.dataTransfer?.files?.[0]);
    });
    area.addEventListener('input', () => {feedback.textContent = ''});
    passInput.addEventListener('input', () => {feedback.textContent = ''});

    right.addEventListener('submit', e => {
      e.preventDefault();
      const res = options.onImport?.(area.value, passInput.value);
      if (res?.ok) {close();return}
      feedback.style.color = '#dfaa76';
      feedback.textContent = res?.message || '存档或密码无效，请检查后重试。';
      if (res?.needPassphrase || /口令|密码/.test(feedback.textContent)) passInput.focus();
      else area.focus();
    });

    right.append(rTitle, rSub, dropZone, area, passLabel, passRow, feedback, submitBtn);
    shell.append(left, right);
    overlay.appendChild(shell);
    document.body.appendChild(overlay);
    modal = overlay;
  }
  const safeAreaProbe=document.createElement('div');
  safeAreaProbe.style.cssText='position:fixed;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)';
  document.body.append(safeAreaProbe);
  const isFullscreen=()=>!!(document.fullscreenElement||document.webkitFullscreenElement);

  window.wx = {
    createCanvas() {
      const c = document.createElement('canvas');
      if (!main) {
        main = c; document.body.prepend(c);
        const point = e => ({identifier:e.pointerId,clientX:e.clientX,clientY:e.clientY});
        const event = e => ({touches:[...pointers.values()],changedTouches:[point(e)]});
        c.addEventListener('pointerdown', e => {
          if(e.pointerType==='mouse'&&e.button!==0)return;
          pointers.set(e.pointerId,point(e));c.setPointerCapture(e.pointerId);emit('start',event(e));
        });
        c.addEventListener('pointermove', e => {if(pointers.has(e.pointerId)){pointers.set(e.pointerId,point(e));emit('move',event(e))}});
        const end = (e,type) => {if(!pointers.delete(e.pointerId))return;emit(type,event(e))};
        c.addEventListener('pointerup',e=>end(e,'end'));c.addEventListener('pointercancel',e=>end(e,'cancel'));c.addEventListener('lostpointercapture',e=>end(e,'cancel'));
        c.addEventListener('wheel',e=>{
          const value={clientX:e.clientX,clientY:e.clientY,deltaY:e.deltaY,deltaMode:e.deltaMode};
          let handled=false;for(const fn of listeners.wheel)if(fn(value))handled=true;
          if(handled)e.preventDefault();
        },{passive:false});
      }
      return c;
    },
    getWindowInfo(){
      const canvas=main?.getBoundingClientRect();
      const width=canvas?.width||innerWidth,height=canvas?.height||innerHeight;
      const style=getComputedStyle(safeAreaProbe);
      const inset=edge=>parseFloat(style['padding'+edge])||0;
      return {windowWidth:width,windowHeight:height,pixelRatio:devicePixelRatio,
        safeArea:{left:inset('Left'),top:inset('Top'),right:width-inset('Right'),bottom:height-inset('Bottom')}};
    },
    isFullscreen,
    canFullscreen:()=>isFullscreen()||!!(document.fullscreenEnabled||document.webkitFullscreenEnabled),
    async toggleFullscreen(){
      if(isFullscreen()){
        const exit=document.exitFullscreen||document.webkitExitFullscreen;
        await exit.call(document);
      }else{
        const root=document.documentElement,enter=root.requestFullscreen||root.webkitRequestFullscreen;
        await enter.call(root);
      }
    },
    getStorageSync:key=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}},
    setStorageSync:(key,value)=>localStorage.setItem(key,JSON.stringify(value)),
    onTouchStart:fn=>listeners.start.push(fn),onTouchMove:fn=>listeners.move.push(fn),onTouchEnd:fn=>listeners.end.push(fn),onTouchCancel:fn=>listeners.cancel.push(fn),onMouseWheel:fn=>listeners.wheel.push(fn),
    onHide:fn=>listeners.hide.push(fn),onShow:fn=>listeners.show.push(fn),onWindowResize:fn=>listeners.resize.push(fn),
    vibrateShort:()=>navigator.vibrate?.(15),
    // 用 HTMLAudioElement 模拟微信小游戏的 InnerAudioContext，让同一套音乐代码跑在浏览器里。
    createInnerAudioContext() {
      const el = new Audio();el.preload='auto';
      return {
        get src(){return el.getAttribute('src')||''},set src(v){el.src=v},
        get loop(){return el.loop},set loop(v){el.loop=!!v},
        get volume(){return el.volume},set volume(v){el.volume=Math.max(0,Math.min(1,Number(v)||0))},
        get autoplay(){return el.autoplay},set autoplay(v){el.autoplay=!!v},
        play(){return el.play()},pause(){el.pause()},
        stop(){el.pause();try{el.currentTime=0}catch{}},
        seek(t){try{el.currentTime=t}catch{}},
        destroy(){el.pause();el.removeAttribute('src');el.load()},
        onError(fn){el.addEventListener('error',()=>fn({errMsg:'audio playback error'}))},
        onEnded(fn){el.addEventListener('ended',fn)},
        onCanplay(fn){el.addEventListener('canplay',fn)},
      };
    },
    showModal,
    openSaveExport,
    openSaveImport,
    openStartScreen,
  };
  const hide = () => {pointers.clear();emit('cancel',{touches:[],changedTouches:[]});emit('hide')};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)hide();else emit('show')});
  window.addEventListener('pagehide',hide);
  window.addEventListener('pageshow',event=>{if(event.persisted&&!document.hidden)emit('show')});
  window.addEventListener('resize',()=>emit('resize'));
  window.visualViewport?.addEventListener('resize',()=>emit('resize'));
  document.addEventListener('fullscreenchange',()=>emit('resize'));
  document.addEventListener('webkitfullscreenchange',()=>emit('resize'));
})();
