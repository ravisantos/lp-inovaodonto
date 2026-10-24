/* ==========================================================================
   Inovaodonto — motor de movimento (sem dependências)

   Por que não GSAP: as necessidades aqui são poucas (progresso ligado ao
   scroll, máscaras e entradas) e cabem em ~200 linhas. Isso evita 100 KB+ de
   biblioteca e uma dependência externa numa hospedagem estática.

   Como funciona
   - O JS só mede a posição dos elementos e grava variáveis CSS
     (--p, --lp, --a, --py, --sp). Quem desenha é o CSS, usando transform,
     opacity e clip-path (sem recalcular layout).
   - A rolagem continua nativa; o loop roda em requestAnimationFrame e só
     processa os elementos que estão perto da tela.
   - Atributos usados no HTML:
       data-split              títulos revelados palavra a palavra (entrada)
       data-reveal="rise|clip|line"   entradas disparadas ao aparecer
       data-fill               texto que "acende" palavra por palavra
       data-scroll="parallax"  desloca o elemento (data-speed)
       data-scroll="leave"     --p = quanto a seção já saiu da tela
       data-scroll="track"     seção fixada (sticky) com progresso --p
       data-scroll="linked"    --lp ligado ao scroll (data-track, data-range)
       data-scroll="focus"     --a = proximidade do centro da tela
   - Sem movimento (prefers-reduced-motion) ou se algo falhar, o <html> perde
     a classe "m" e tudo aparece no estado final.
   ========================================================================== */
(() => {
  'use strict';

  const root = document.documentElement;
  if (!root.classList.contains('m')) return; // movimento reduzido ou já em modo de falha
  if (!('IntersectionObserver' in window)) { root.classList.remove('m'); return; }

  try {
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

    /* 1. Divisão de texto em palavras ------------------------------------ */
    const splitWords = (el, outer, inner) => {
      const label = el.textContent.replace(/\s+/g, ' ').trim();
      const words = [];

      const walk = (node) => {
        [...node.childNodes].forEach((child) => {
          if (child.nodeType === Node.TEXT_NODE) {
            const frag = document.createDocumentFragment();
            child.textContent.split(/(\s+)/).forEach((part) => {
              if (!part) return;
              if (/^\s+$/.test(part)) { frag.append(' '); return; }
              const w = document.createElement('span');
              w.className = outer;
              w.setAttribute('aria-hidden', 'true');
              if (inner) {
                const i = document.createElement('span');
                i.className = inner;
                i.textContent = part;
                w.append(i);
              } else {
                w.textContent = part;
              }
              words.push(w);
              frag.append(w);
            });
            child.replaceWith(frag);
          } else if (child.nodeType === Node.ELEMENT_NODE) {
            walk(child);
          }
        });
      };

      walk(el);
      words.forEach((w, i) => w.style.setProperty('--i', i));
      el.style.setProperty('--n', words.length);

      // leitores de tela recebem o texto inteiro, sem as palavras quebradas
      const sr = document.createElement('span');
      sr.className = 'sr-only';
      sr.textContent = label;
      el.prepend(sr);
    };

    document.querySelectorAll('[data-split]').forEach((el) => splitWords(el, 'w', 'w__i'));
    document.querySelectorAll('[data-fill]').forEach((el) => splitWords(el, 'f', null));

    /* 2. Entradas disparadas ao aparecer --------------------------------- */
    // Um elemento com clip-path próprio é visto como "invisível" pelo
    // IntersectionObserver; por isso, nas revelações por recorte observamos o
    // elemento pai e liberamos os filhos junto com ele.
    const clipHosts = new Map();

    const reveal = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        (clipHosts.get(entry.target) || []).forEach((child) => child.classList.add('is-in'));
        reveal.unobserve(entry.target);
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });

    const start = () => {
      document.querySelectorAll('[data-split], [data-reveal]').forEach((el) => {
        if (el.dataset.reveal === 'clip') {
          const host = el.parentElement;
          if (!clipHosts.has(host)) clipHosts.set(host, []);
          clipHosts.get(host).push(el);
          reveal.observe(host);
        } else {
          reveal.observe(el);
        }
      });
    };

    // espera a fonte carregar para o texto não "pular" depois de dividido
    const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    Promise.race([fontsReady, new Promise((r) => setTimeout(r, 900))]).then(() => {
      requestAnimationFrame(start);
    });

    /* 3. Variáveis ligadas ao scroll ------------------------------------- */
    const items = [...document.querySelectorAll('[data-scroll]')].map((el) => ({
      el,
      type: el.dataset.scroll,
      speed: parseFloat(el.dataset.speed || '0'),
      range: (el.dataset.range || '0,1').split(',').map(Number),
      track: el.dataset.track ? document.querySelector(el.dataset.track) : null,
      pin: el.dataset.pin ? el.querySelector(el.dataset.pin) : null,
      on: false,
      sticky: false,
      p: 0
    }));
    const byEl = new Map(items.map((it) => [it.el, it]));

    const watch = new IntersectionObserver((entries) => {
      entries.forEach((e) => { byEl.get(e.target).on = e.isIntersecting; });
      schedule();
    }, { rootMargin: '30% 0px 30% 0px' });
    items.forEach((it) => watch.observe(it.el));

    let vh = window.innerHeight;
    let ticking = false;

    const measureSticky = () => {
      items.forEach((it) => {
        if (it.type === 'track' && it.pin) it.sticky = getComputedStyle(it.pin).position === 'sticky';
      });
    };

    const update = () => {
      ticking = false;
      const small = window.innerWidth < 900;

      // leitura de todas as medidas antes de qualquer escrita (evita reflow)
      const doc = root.scrollHeight - vh;
      const sp = doc > 0 ? clamp(window.scrollY / doc) : 0;
      const live = items.filter((it) => it.on);
      const rects = live.map((it) => it.el.getBoundingClientRect());

      // 1ª passada: seções fixadas, para os elementos "linked" dependerem delas
      live.forEach((it, k) => {
        if (it.type !== 'track') return;
        const r = rects[k];
        it.p = it.sticky ? clamp(-r.top / Math.max(1, r.height - vh)) : 0;
      });

      const writes = [];
      live.forEach((it, k) => {
        const r = rects[k];
        switch (it.type) {
          case 'parallax': {
            const off = (r.top + r.height / 2 - vh / 2) / vh;
            writes.push([it.el, '--py', `${(off * it.speed * vh * (small ? 0.5 : 1)).toFixed(1)}px`]);
            break;
          }
          case 'leave':
            writes.push([it.el, '--p', clamp(-r.top / r.height).toFixed(4)]);
            break;
          case 'track':
            writes.push([it.el, '--p', it.p.toFixed(4)]);
            break;
          case 'focus': {
            const centre = r.top + r.height / 2;
            const a = 1 - clamp(Math.abs(centre - vh * 0.5) / (vh * 0.34));
            writes.push([it.el, '--a', a.toFixed(3)]);
            break;
          }
          case 'linked': {
            const [a, b] = it.range;
            const host = it.track && byEl.get(it.track);
            let p;
            if (host && host.sticky) {
              p = clamp((host.p - a) / (b - a));
            } else {
              // sem seção fixada (celular): progresso pela própria posição na tela
              p = clamp((vh * 0.92 - r.top) / (vh * 0.92 - vh * 0.4 + r.height * 0.5));
            }
            writes.push([it.el, '--lp', p.toFixed(4)]);
            break;
          }
          default:
            break;
        }
      });

      root.style.setProperty('--sp', sp.toFixed(4));
      writes.forEach(([el, name, value]) => el.style.setProperty(name, value));
    };

    function schedule() {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', () => {
      vh = window.innerHeight;
      measureSticky();
      schedule();
    });
    window.addEventListener('load', () => { measureSticky(); schedule(); });

    measureSticky();
    schedule();

    clearTimeout(window.__mf); // inicialização concluída: cancela o modo de falha
  } catch (err) {
    // qualquer erro: mostra tudo no estado final
    root.classList.remove('m');
    if (window.console) console.error('[motion]', err);
  }
})();
