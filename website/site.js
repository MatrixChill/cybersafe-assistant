// Comportamento do site. Sem dependências. Sem JavaScript, todo o conteúdo e os
// downloads continuam acessíveis: isto só acrescenta menu, efeitos e demonstrações.
(() => {
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const en = root.lang.startsWith('en');
  const tr = (pt, eng) => (en ? eng : pt);

  // Perfis visuais: escolha guardada no browser, ou automática pelas capacidades do aparelho.
  const autoProfile = () => {
    const mem = navigator.deviceMemory, cores = navigator.hardwareConcurrency || 4;
    if (reduced.matches || navigator.connection?.saveData || (mem && mem <= 4) || cores <= 4) return 'lite';
    return cores >= 8 && (!mem || mem >= 8) ? 'cinematic' : 'balanced';
  };
  let stored = null;
  try { stored = localStorage.getItem('cs-fx'); } catch { /* armazenamento bloqueado */ }
  const setFx = (fx) => {
    root.dataset.fx = fx;
    document.querySelectorAll('[data-fx]').forEach((b) => { if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', String(b.dataset.fx === fx)); });
    document.dispatchEvent(new CustomEvent('cs-fx'));
  };
  setFx(stored || autoProfile());
  const picker = document.querySelector('.fx-picker');
  if (picker) {
    picker.hidden = false;
    picker.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-fx]');
      if (b) { setFx(b.dataset.fx); try { localStorage.setItem('cs-fx', b.dataset.fx); } catch { /* ignorar */ } }
    });
    const motion = picker.querySelector('[data-motion-toggle]');
    motion?.addEventListener('click', () => {
      const paused = root.dataset.motion !== 'paused';
      if (paused) root.dataset.motion = 'paused'; else delete root.dataset.motion;
      motion.setAttribute('aria-pressed', String(paused));
      motion.textContent = paused ? tr('Retomar animações', 'Resume animations') : tr('Parar animações', 'Stop animations');
      document.dispatchEvent(new CustomEvent('cs-fx'));
    });
  }
  const still = () => reduced.matches || root.dataset.motion === 'paused' || root.dataset.fx === 'lite';

  // Menu em ecrãs estreitos. Escape fecha e devolve o foco ao botão.
  const button = document.querySelector('.menu');
  const nav = document.getElementById('menu-principal');
  if (button && nav) {
    const close = () => { nav.classList.remove('open'); button.setAttribute('aria-expanded', 'false'); };
    button.addEventListener('click', () => {
      const open = button.getAttribute('aria-expanded') === 'true';
      button.setAttribute('aria-expanded', String(!open));
      nav.classList.toggle('open', !open);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.classList.contains('open')) { close(); button.focus(); }
    });
  }

  // Inclinação do núcleo com o rato. Só com ponteiro fino e efeitos não leves.
  const stage = document.querySelector('.hero-stage');
  if (stage && matchMedia('(pointer: fine)').matches) {
    let frame = 0;
    addEventListener('pointermove', (e) => {
      if (still() || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
        stage.style.setProperty('--tilt-x', (x * 12).toFixed(2));
        stage.style.setProperty('--tilt-y', (-y * 10).toFixed(2));
      });
    }, { passive: true });
  }

  // Partículas em órbita, em canvas 2D. Param fora do ecrã, com o separador oculto e no perfil leve.
  const canvas = document.querySelector('canvas[data-particles]');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    let parts = [], raf = 0, visible = true, w = 0, h = 0;
    const size = () => {
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      const r = canvas.getBoundingClientRect();
      w = r.width; h = r.height; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = root.dataset.fx === 'cinematic' ? 90 : 40;
      parts = Array.from({ length: n }, (_, i) => ({
        a: Math.random() * Math.PI * 2, r: .3 + Math.random() * .2, tilt: i % 3 === 0 ? .26 : .34,
        s: (.0007 + Math.random() * .0016) * (i % 2 ? 1 : -1), z: Math.random(), hue: i % 4 === 0,
      }));
    };
    const step = () => setTimeout(() => { raf = 0; if (visible && !document.hidden && !still()) raf = requestAnimationFrame(draw); }, root.dataset.fx === 'cinematic' ? 40 : 60);
    const draw = (t = 0) => {
      raf = 0;
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2;
      for (const p of parts) {
        p.a += p.s * (root.dataset.fx === 'cinematic' ? 2.4 : 3.6);
        const x = cx + Math.cos(p.a) * p.r * w, y = cy + Math.sin(p.a) * p.r * h * p.tilt;
        const front = Math.sin(p.a) > 0, d = front ? 3 : 2;
        ctx.globalAlpha = (front ? .9 : .35) * (.4 + p.z * .6);
        ctx.fillStyle = p.hue ? '#9c95ee' : '#5ce6ed';
        ctx.fillRect(x - d / 2, y - d / 2, d, d);
      }
      raf = -1; step();
    };
    const kick = () => { if (!raf && visible && !document.hidden && !still()) raf = requestAnimationFrame(draw); else if (still()) ctx.clearRect(0, 0, w, h); };
    size();
    new IntersectionObserver(([en]) => { visible = en.isIntersecting; kick(); }).observe(canvas);
    document.addEventListener('visibilitychange', kick);
    document.addEventListener('cs-fx', () => { size(); kick(); });
    reduced.addEventListener?.('change', kick);
    let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(size, 200); });
    if (!still()) { ctx.clearRect(0, 0, w, h); kick(); }
  }

  // Separadores dos motores, com o padrão de teclado do ARIA (setas, Home, End).
  const tablist = document.querySelector('[role="tablist"]');
  if (tablist) {
    const tabs = [...tablist.querySelectorAll('[role="tab"]')];
    const map = document.querySelector('[data-engine-map]');
    const select = (tab, focus) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      });
      if (map) map.dataset.active = tab.dataset.engine;
      if (focus) tab.focus();
    };
    tablist.addEventListener('click', (e) => { const t = e.target.closest('[role="tab"]'); if (t) select(t); });
    tablist.addEventListener('keydown', (e) => {
      const i = tabs.indexOf(document.activeElement);
      const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (next === undefined || i < 0) return;
      e.preventDefault(); select(tabs[(next + tabs.length) % tabs.length], true);
    });
  }

  // Demonstração da análise: valores escritos à mão, nada é lido do computador.
  const scan = document.querySelector('[data-scan-demo]');
  if (scan) {
    const steps = [
      ['clean', tr('sem correspondência', 'no match')], ['clean', tr('sem assinatura', 'no signature')],
      ['hit', tr('regra: extensão dupla', 'rule: double extension')], ['hit', tr('entropia alta em .text', 'high entropy in .text')],
    ];
    const run = scan.querySelector('[data-run]'), out = scan.querySelector('.verdict');
    const items = [...scan.querySelectorAll('.pipeline li')];
    run.addEventListener('click', async () => {
      run.disabled = true; out.textContent = '';
      items.forEach((li) => { li.dataset.state = ''; li.querySelector('.res').textContent = tr('à espera', 'waiting'); });
      const wait = (ms) => new Promise((r) => setTimeout(r, still() ? 0 : ms));
      for (const [i, li] of items.entries()) {
        li.dataset.state = 'run'; li.querySelector('.res').textContent = tr('a analisar', 'scanning');
        await wait(520);
        li.dataset.state = steps[i][0]; li.querySelector('.res').textContent = steps[i][1];
      }
      out.innerHTML = tr('<strong>Resultado: suspeito.</strong> Dois motores independentes concordam (YARA e motor nativo). O HashDB e o ClamAV não conhecem o ficheiro, o que é compatível com uma variante nova.',
        '<strong>Result: suspicious.</strong> Two independent engines agree (YARA and the native engine). HashDB and ClamAV do not know the file, which fits a new variant.');
      run.disabled = false; run.textContent = tr('Repetir a demonstração', 'Run the demo again');
    });
  }

  // Perfis de recursos: valores do código da aplicação (smartOptimization.ts e os testes da app).
  const prof = document.querySelector('[data-profile-demo]');
  if (prof) {
    const P = { balanced: [2, 30], economical: [6, 10], ultra: [12, 5] };
    const apply = (k) => {
      const [s, c] = P[k];
      prof.querySelectorAll('[data-profile]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.profile === k)));
      prof.querySelector('[data-bar="interval"]').style.setProperty('--w', `${(2 / s) * 100}%`);
      prof.querySelector('[data-bar="calls"]').style.setProperty('--w', `${(c / 30) * 100}%`);
      prof.querySelector('[data-out="interval"]').textContent = tr(`a cada ${s} s`, `every ${s} s`);
      prof.querySelector('[data-out="calls"]').textContent = tr(`${c} por minuto`, `${c} per minute`);
    };
    prof.addEventListener('click', (e) => { const b = e.target.closest('[data-profile]'); if (b) apply(b.dataset.profile); });
    apply('balanced');
  }

  // Developer Shield: achados que o módulo real produziria para o exemplo fictício.
  const dev = document.querySelector('[data-dev-demo]');
  if (dev) {
    dev.querySelector('[data-run]').addEventListener('click', () => {
      dev.querySelector('.verdict').innerHTML = en ?
        '<p class="finding"><span class="status s-exp">Network</span> The <code>postinstall</code> script downloads code from the internet during installation.</p>' +
        '<p class="finding"><span class="status" style="color:var(--risk)">Execution</span> The download is piped straight into <code>sh</code>, without any check.</p>' +
        '<p class="finding"><span class="status s-exp">Origin</span> The <code>util-x</code> dependency comes from a URL, not from the npm registry.</p>' :
        '<p class="finding"><span class="status s-exp">Rede</span> O script <code>postinstall</code> descarrega código da internet durante a instalação.</p>' +
        '<p class="finding"><span class="status" style="color:var(--risk)">Execução</span> O que é descarregado é passado diretamente a <code>sh</code>, sem verificação.</p>' +
        '<p class="finding"><span class="status s-exp">Origem</span> A dependência <code>util-x</code> vem de um URL e não do registo npm.</p>';
    });
  }

  // Pesquisa local: índice construído a partir das próprias páginas do site, no browser.
  const search = document.querySelector('[data-search]');
  if (search) {
    const input = search.querySelector('input'), list = search.querySelector('ul');
    const files = [...new Set([...document.querySelectorAll('footer a[href$=".html"]')].map((a) => a.getAttribute('href')))];
    let index = null;
    const load = async () => index ??= Promise.all(files.map(async (f) => {
      try {
        const html = await (await fetch(f)).text();
        const doc = new DOMParser().parseFromString(html, 'text/html');
        return { f, title: doc.querySelector('h1')?.textContent ?? f, text: doc.querySelector('main')?.textContent.replace(/\s+/g, ' ') ?? '' };
      } catch { return null; }
    })).then((r) => r.filter(Boolean));
    let t;
    input.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(async () => {
        const q = input.value.trim().toLowerCase();
        list.textContent = '';
        if (q.length < 2) return;
        const hits = (await load()).filter((p) => p.text.toLowerCase().includes(q)).slice(0, 8);
        if (!hits.length) { list.innerHTML = tr('<li>Nada encontrado. Experimente outra palavra.</li>', '<li>Nothing found. Try another word.</li>'); return; }
        for (const h of hits) {
          const i = h.text.toLowerCase().indexOf(q), li = document.createElement('li'), a = document.createElement('a');
          a.href = h.f; a.textContent = h.title; li.append(a, document.createElement('br'));
          li.append(Object.assign(document.createElement('span'), { className: 'muted', textContent: `…${h.text.slice(Math.max(0, i - 50), i + 70)}…` }));
          list.append(li);
        }
      }, 180);
    });
  }

  // Revelação ao scroll e foco de luz nos blocos: só quando há movimento.
  const reveal = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -10% 0px' });
    reveal.forEach((el) => io.observe(el));
  } else reveal.forEach((el) => el.classList.add('in'));
  document.querySelectorAll('.tile').forEach((tile) => tile.addEventListener('pointermove', (e) => {
    if (root.dataset.fx !== 'cinematic') return;
    const r = tile.getBoundingClientRect();
    tile.style.setProperty('--mx', `${e.clientX - r.left}px`); tile.style.setProperty('--my', `${e.clientY - r.top}px`);
  }, { passive: true }));
})();
