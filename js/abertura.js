
  // Montagem do menu enquanto o jogo carrega. `etapa(p)` diz quanto já carregou (0 a 1)
  // e devolve a vez ao navegador, para os botões irem aparecendo sobre o fundo.
  const Abertura = (() => {
    const $ = id => document.getElementById(id), H = document.documentElement,
      carga = $('carga'), agora = () => performance.now(), espera = ms => new Promise(ok => setTimeout(ok, ms));
    let dentro = false;
    try {
      const s = JSON.parse(localStorage.getItem('erc.sessao'));
      dentro = !!s && typeof s.a === 'string' && typeof s.r === 'string' && Number.isFinite(s.exp);
    } catch {}
    const logo = document.querySelector('.logo');
    if (!dentro){
      if (logo && $('eLogo')) $('eLogo').append(logo);
      if ($('menu')) $('menu').hidden = true;
      if ($('entrada')) $('entrada').hidden = false;
    }
    const perfil = document.querySelector('#menu .perfil');   // só entra depois que o jogo escreveu o nome e a foto nele
    // O modo é uma preferência da conta; não reabrir um cache local antigo.
    const seg = document.querySelector('#menu .seg');
    if (seg) seg.dataset.v = 'no';
    const modoNo = document.querySelector('#menu [data-modo=no]');
    if (modoNo) modoNo.setAttribute('aria-pressed', 'true');
    const dono = dentro ? document.querySelector('#menu .title') : $('eLogo');
    const pecas = [...new Set((dentro ? [
      '#menu .modo', '#bJogar', '#bMulti', '#bChat', '#bSkins',
      '#menu [data-go=ranking]', '#menu [data-go=codigos]', '#menu [data-go=espiar]',
      '#menu .top [data-go=config]', '#bSom', '#bCheia', '#bNoite',
      '#menu .top .icon:not(#bMega,#bSom,#bCheia,#bNoite,[data-go=config])',
      '#menu .perfil', '#bolso', '#bMega'
    ] : ['#eCriar', '#eEntrar']).flatMap(q => [...document.querySelectorAll(q)]))];
    // a logo começa grande, no meio da tela, e depois vai para o lugar dela
    if (logo && dono){
      const l = logo.getBoundingClientRect(), d = dono.getBoundingClientRect();
      if (l.width && d.width){
        const k = Math.min(innerWidth * .84, innerHeight * .72, 520) / l.width;
        dono.style.transformOrigin = `${l.left + l.width / 2 - d.left}px ${l.top + l.height / 2 - d.top}px`;
        dono.style.transform = `translate(${innerWidth / 2 - l.left - l.width / 2}px,${innerHeight * .45 - l.top - l.height / 2}px) scale(${k})`;
      }
    }
    H.classList.add('monta', 'logo1');
    const t0 = agora();
    let pode = 0, i = 0, ult = 0, pousou = 0, passo = 115;
    function bate(){
      const a = agora();
      if (!pousou){
        if (pode > 0 && a - t0 > 950){
          pousou = a;
          if (dono){ dono.style.transition = 'transform .5s cubic-bezier(.4,0,.2,1)'; dono.style.transform = ''; }
        }
        return;
      }
      if (a - pousou < 430) return;
      while (i < pecas.length && pecas[i].hidden) pecas[i++].classList.add('posta');   // quem não aparece para esta pessoa não gasta a vez
      if (i < Math.floor(pode * pecas.length + .001) && a - ult >= passo && (pode >= .95 || pecas[i] !== perfil)) pecas[i++].classList.add('posta');
    }
    const rel = setInterval(bate, 30);
    function etapa(p, dura){
      pode = Math.max(pode, p);
      const b = carga && carga.querySelector('.barra i'), trilha = carga && carga.querySelector('.barra');
      if (b){
        b.style.transitionDuration = dura ? dura + 's' : '';
        b.style.transform = `translateX(${(dura ? Math.min(1, p + .07) : p) * 100 - 100}%)`;
      }
      if (trilha) trilha.setAttribute('aria-valuenow', Math.round(p * 100));
      bate();
      return new Promise(ok => { requestAnimationFrame(() => setTimeout(ok, 0)); setTimeout(ok, 90); });
    }
    const para = e => {
      if (!H.classList.contains('monta')) return;
      if (e.type === 'pointerdown') passo = 35;   // tocar na tela só apressa a montagem
      else { e.stopImmediatePropagation(); e.preventDefault(); }
    };
    for (const n of ['pointerdown', 'click', 'keydown']) addEventListener(n, para, true);
    function desembloqueia(){ for (const n of ['pointerdown', 'click', 'keydown']) removeEventListener(n, para, true); }
    return { etapa,
      async termina(conta){
        await Promise.race([conta, espera(2500)]);
        etapa(1);
        while (i < pecas.length) await espera(30);
        await espera(400);
        clearInterval(rel);
      },
      abre(){
        clearInterval(rel);
        H.classList.remove('monta', 'logo1'); H.classList.add('ja');
        if (dono) dono.removeAttribute('style');
        pecas.forEach(p => p.classList.remove('posta'));
        desembloqueia();
        if (carga){ carga.classList.add('vai'); setTimeout(() => carga.remove(), 700); }
      },
      falhou(e){
        console.error(e); clearInterval(rel); desembloqueia();
        if ($('cgMsg')){ $('cgMsg').textContent = 'O jogo não conseguiu abrir. Feche e abra de novo.'; $('cgMsg').hidden = false; }
      }
    };
  })();
