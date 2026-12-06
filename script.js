(function () {
  'use strict';

  // ---------- Header shadow on scroll + back-to-top ----------
  const header = document.querySelector('.site-header');
  const toTop = document.querySelector('.to-top');
  function onScroll() {
    const y = window.scrollY;
    if (header) header.classList.toggle('scrolled', y > 10);
    if (toTop) toTop.classList.toggle('show', y > 600);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  if (toTop) toTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

  // ---------- Mobile menu ----------
  const toggle = document.querySelector('.menu-toggle');
  const links = document.querySelector('.nav-links');
  if (toggle && links) {
    toggle.addEventListener('click', () => {
      const open = links.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = open ? 'Close' : 'Menu';
    });
    links.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
      links.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.textContent = 'Menu';
    }));
  }

  // ---------- Reveal on scroll ----------
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach(el => io.observe(el));
  } else {
    revealEls.forEach(el => el.classList.add('in'));
  }

  // ---------- Rotating words in hero ----------
  const rotator = document.querySelector('[data-rotate]');
  if (rotator) {
    const words = rotator.dataset.rotate.split('|');
    let i = 0;
    const spans = words.map((w, idx) => {
      const s = document.createElement('span');
      s.textContent = w;
      if (idx > 0) s.style.display = 'none';
      rotator.appendChild(s);
      return s;
    });
    const hideFirstLetterGap = () => { rotator.style.minWidth = '0'; };
    hideFirstLetterGap();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setInterval(() => {
        const current = spans[i];
        current.classList.add('out');
        setTimeout(() => {
          current.style.display = 'none';
          current.classList.remove('out');
          i = (i + 1) % spans.length;
          spans[i].style.display = 'inline-block';
          spans[i].classList.add('out');
          requestAnimationFrame(() => requestAnimationFrame(() => spans[i].classList.remove('out')));
        }, 400);
      }, 2400);
    }
  }

  // ---------- Accordion (services) ----------
  document.querySelectorAll('.acc-item').forEach(item => {
    const btn = item.querySelector('.acc-btn');
    if (!btn) return;
    btn.setAttribute('aria-expanded', item.classList.contains('open') ? 'true' : 'false');
    btn.addEventListener('click', () => {
      const isOpen = item.classList.toggle('open');
      btn.setAttribute('aria-expanded', String(isOpen));
    });
  });

  // Open the matching service when arriving via a link such as services.html#video
  if (window.location.hash) {
    const target = document.querySelector('.acc-item' + window.location.hash);
    if (target) {
      target.classList.add('open');
      const b = target.querySelector('.acc-btn');
      if (b) b.setAttribute('aria-expanded', 'true');
      setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    }
  }

  // ---------- Work filter ----------
  const filterBtns = document.querySelectorAll('.filter-btn');
  const projects = document.querySelectorAll('.project');
  if (filterBtns.length && projects.length) {
    filterBtns.forEach(btn => btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const f = btn.dataset.filter;
      projects.forEach(p => {
        const match = f === 'all' || p.dataset.cat === f;
        p.classList.toggle('hide', !match);
      });
    }));
  }

  // ---------- Contact form (opens the visitor's email app; nothing is stored) ----------
  const form = document.querySelector('#contact-form');
  if (form) {
    const EMAIL = 'hussnainwaheed74@gmail.com';
    const validators = {
      name: v => v.trim().length >= 2,
      email: v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()),
      message: v => v.trim().length >= 10
    };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      let valid = true;
      Object.keys(validators).forEach(key => {
        const input = form.elements[key];
        const wrap = input.closest('.field');
        const ok = validators[key](input.value);
        wrap.classList.toggle('invalid', !ok);
        if (!ok) valid = false;
      });
      if (!valid) {
        const firstBad = form.querySelector('.field.invalid input, .field.invalid textarea');
        if (firstBad) firstBad.focus();
        return;
      }
      const data = new FormData(form);
      const subject = `Project enquiry: ${data.get('service') || 'General'}`;
      const body = [
        `Name: ${data.get('name')}`,
        `Email: ${data.get('email')}`,
        `Service: ${data.get('service') || 'Not specified'}`,
        '',
        data.get('message')
      ].join('\n');
      window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      const status = document.querySelector('#form-status');
      if (status) status.textContent = 'Your email app should open with the message ready to send. If it doesn\'t, email us directly at ' + EMAIL + '.';
    });
  }

  // ---------- Current year in footer ----------
  document.querySelectorAll('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });
})();
