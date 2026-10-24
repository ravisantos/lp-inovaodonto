/* ==========================================================================
   Inovaodonto — comportamento da página
   1. Configuração dos contatos (WhatsApp)
   2. Links de WhatsApp
   3. Menu mobile
   4. Cabeçalho (sombra ao rolar) e item ativo do menu
   5. Ano do rodapé
   ========================================================================== */
(() => {
  'use strict';

  /* 1. CONFIGURAÇÃO ------------------------------------------------------
     Para trocar um número, edite apenas "phone" (formato: 55 + DDD + número,
     só dígitos). Os números abaixo foram retirados do design; confirme com
     a clínica antes de publicar. Se "phone" ficar vazio, o botão apenas
     leva o visitante à seção de unidades. */
  const WHATSAPP = {
    'mariana': {
      label: 'Mariana',
      phone: '5531996303040',
      message: 'Olá! Vim pelo site e gostaria de falar com a Inovaodonto Mariana.'
    },
    'ouro-preto': {
      label: 'Ouro Preto',
      phone: '5531989430141',
      message: 'Olá! Vim pelo site e gostaria de falar com a Inovaodonto Ouro Preto.'
    }
  };

  /* 2. LINKS DE WHATSAPP ------------------------------------------------- */
  document.querySelectorAll('[data-whatsapp]').forEach((link) => {
    const unit = WHATSAPP[link.dataset.whatsapp];
    if (!unit || !/^\d{12,13}$/.test(unit.phone)) return;

    link.href = `https://wa.me/${unit.phone}?text=${encodeURIComponent(unit.message)}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';

    const hint = document.createElement('span');
    hint.className = 'sr-only';
    hint.textContent = ` (abre o WhatsApp da unidade ${unit.label} em nova aba)`;
    link.append(hint);
  });

  /* 3. MENU MOBILE ------------------------------------------------------- */
  const toggle = document.querySelector('.nav-toggle');
  const menu = document.getElementById('menu');
  const desktop = window.matchMedia('(min-width: 900px)');

  if (toggle && menu) {
    const label = toggle.querySelector('.sr-only');

    const setMenu = (open) => {
      menu.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      if (label) label.textContent = open ? 'Fechar menu' : 'Abrir menu';
    };

    toggle.addEventListener('click', () => {
      setMenu(toggle.getAttribute('aria-expanded') !== 'true');
    });

    menu.addEventListener('click', (event) => {
      if (event.target.closest('a')) setMenu(false);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        toggle.focus();
      }
    });

    document.addEventListener('click', (event) => {
      if (!event.target.closest('.site-header')) setMenu(false);
    });

    desktop.addEventListener('change', (event) => {
      if (event.matches) setMenu(false);
    });
  }

  /* 4. CABEÇALHO E ITEM ATIVO ------------------------------------------- */
  const header = document.querySelector('.site-header');
  if (header) {
    let ticking = false;
    const update = () => {
      header.classList.toggle('is-scrolled', window.scrollY > 8);
      ticking = false;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }, { passive: true });
    update();
  }

  const navLinks = [...document.querySelectorAll('.nav__list a')];
  if ('IntersectionObserver' in window && navLinks.length) {
    const byId = new Map(navLinks.map((a) => [a.getAttribute('href').slice(1), a]));
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        navLinks.forEach((a) => a.removeAttribute('aria-current'));
        const active = byId.get(entry.target.id);
        if (active) active.setAttribute('aria-current', 'true');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });

    document.querySelectorAll('main > section[id]').forEach((section) => observer.observe(section));
  }

  /* 5. ANO DO RODAPÉ ----------------------------------------------------- */
  const year = document.getElementById('ano');
  if (year) year.textContent = String(new Date().getFullYear());
})();
