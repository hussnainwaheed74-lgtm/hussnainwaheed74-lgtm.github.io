/* =========================================================
   TECHNOLOGIA STUDIO — js/app.js
   Interactive layer matching the uploaded React design.

   1. Hero canvas: interactive grid with signal beams and pointer glow
   2. Decrypted text (scramble on mount and on hover)
   3. Split headline (characters rise in sequence)
   4. Spotlight + 3D tilt cards
   5. Magnetic buttons
   6. Mobile menu
   7. Page transition curtain
   8. Case study modal (real projects only)
   9. Contact form (chips, validation, opens the visitor's email app)
  10. Reveal on scroll
   ========================================================= */
(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var EMAIL = 'hussnainwaheed74@gmail.com';

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  var y = $('#year');
  if (y) y.textContent = String(new Date().getFullYear());

  // ---------- 1. Hero canvas: grid, signal beams and pointer glow ----------
  var canvas = $('.hero-canvas');
  if (canvas && !reduce) {
    var ctx = canvas.getContext('2d');
    var W = 0, H = 0, DPR = 1, raf = 0;
    var GRID = 64;
    var pointer = { x: -1000, y: -1000, active: false };
    var pulses = [];

    function seedPulses() {
      pulses = [];
      for (var i = 0; i < 14; i++) {
        pulses.push({
          horizontal: i % 2 === 0,
          lineIndex: Math.floor(Math.random() * 24),
          pos: Math.random() * 1400,
          speed: 0.9 + Math.random() * 1.4,
          length: 90 + Math.random() * 120,
          isBlue: i % 3 === 0
        });
      }
    }

    function resize() {
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width = W * DPR;
      canvas.height = H * DPR;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      var cols = Math.ceil(W / GRID) + 1;
      var rows = Math.ceil(H / GRID) + 1;

      // Grid
      ctx.strokeStyle = 'rgba(31, 36, 45, 0.85)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var c = 0; c <= cols; c++) { ctx.moveTo(c * GRID, 0); ctx.lineTo(c * GRID, H); }
      for (var r = 0; r <= rows; r++) { ctx.moveTo(0, r * GRID); ctx.lineTo(W, r * GRID); }
      ctx.stroke();

      // Signal beams
      pulses.forEach(function (p) {
        p.pos += p.speed;
        if (p.horizontal) {
          var yy = (p.lineIndex % rows) * GRID;
          if (p.pos - p.length > W) { p.pos = -p.length; p.lineIndex = Math.floor(Math.random() * rows); }
          var g = ctx.createLinearGradient(p.pos - p.length, yy, p.pos, yy);
          g.addColorStop(0, 'rgba(61, 90, 254, 0)');
          g.addColorStop(1, p.isBlue ? 'rgba(61, 90, 254, 0.55)' : 'rgba(244, 241, 234, 0.22)');
          ctx.strokeStyle = g;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(Math.max(0, p.pos - p.length), yy);
          ctx.lineTo(Math.min(W, p.pos), yy);
          ctx.stroke();
        } else {
          var xx = (p.lineIndex % cols) * GRID;
          if (p.pos - p.length > H) { p.pos = -p.length; p.lineIndex = Math.floor(Math.random() * cols); }
          var g2 = ctx.createLinearGradient(xx, p.pos - p.length, xx, p.pos);
          g2.addColorStop(0, 'rgba(61, 90, 254, 0)');
          g2.addColorStop(1, p.isBlue ? 'rgba(61, 90, 254, 0.55)' : 'rgba(244, 241, 234, 0.2)');
          ctx.strokeStyle = g2;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(xx, Math.max(0, p.pos - p.length));
          ctx.lineTo(xx, Math.min(H, p.pos));
          ctx.stroke();
        }
      });

      // Pointer glow and nodes
      if (pointer.active) {
        var px = pointer.x, py = pointer.y, R = 240;
        var rad = ctx.createRadialGradient(px, py, 0, px, py, R);
        rad.addColorStop(0, 'rgba(61, 90, 254, 0.14)');
        rad.addColorStop(1, 'rgba(61, 90, 254, 0)');
        ctx.fillStyle = rad;
        ctx.fillRect(px - R, py - R, R * 2, R * 2);

        var sc = Math.max(0, Math.floor((px - R) / GRID)), ec = Math.min(cols, Math.ceil((px + R) / GRID));
        var sr = Math.max(0, Math.floor((py - R) / GRID)), er = Math.min(rows, Math.ceil((py + R) / GRID));
        for (var cc = sc; cc <= ec; cc++) {
          for (var rr = sr; rr <= er; rr++) {
            var nx = cc * GRID, ny = rr * GRID;
            var d = Math.hypot(nx - px, ny - py);
            if (d < R) {
              var a = (1 - d / R) * 0.85;
              ctx.fillStyle = d < 90 ? 'rgba(61, 90, 254, ' + a + ')' : 'rgba(244, 241, 234, ' + (a * 0.55) + ')';
              ctx.fillRect(nx - 2, ny - 2, 4, 4);
            }
          }
        }
      }
      raf = requestAnimationFrame(draw);
    }

    resize();
    seedPulses();
    window.addEventListener('resize', function () { resize(); });
    window.addEventListener('mousemove', function (e) {
      var rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
    }, { passive: true });
    canvas.addEventListener('mouseleave', function () { pointer.active = false; });
    draw();
  }

  // ---------- 2. Decrypted (scramble) text ----------
  var CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/—·';
  function scramble(el) {
    if (el.__busy) return;
    el.__busy = true;
    var original = el.getAttribute('data-text') || el.textContent;
    el.setAttribute('data-text', original);
    var iter = 0;
    var t = setInterval(function () {
      el.textContent = original.split('').map(function (ch, i) {
        if (ch === ' ') return ' ';
        if (i < iter) return original[i];
        return CHARS[Math.floor(Math.random() * CHARS.length)];
      }).join('');
      if (iter >= original.length) {
        clearInterval(t);
        el.textContent = original;
        el.__busy = false;
      }
      iter += 0.5;
    }, 26);
  }
  $$('[data-scramble]').forEach(function (el) {
    if (el.hasAttribute('data-mount')) setTimeout(function () { scramble(el); }, 120);
    if (fine && !reduce) el.addEventListener('mouseenter', function () { scramble(el); });
  });

  // ---------- 3. Split headline ----------
  var split = $('[data-split-hero]');
  if (split) {
    var text = split.getAttribute('data-split-hero');
    split.setAttribute('aria-label', text);
    split.textContent = '';
    var counter = 0;
    text.split(' ').forEach(function (word, wi, arr) {
      var wrap = document.createElement('span');
      wrap.className = 'word';
      word.split('').forEach(function (ch) {
        var s = document.createElement('span');
        s.className = 'ch' + (reduce ? '' : ' hid');
        s.style.transitionDelay = (counter * 20) + 'ms';
        s.textContent = ch;
        counter++;
        wrap.appendChild(s);
      });
      split.appendChild(wrap);
      if (wi < arr.length - 1) split.appendChild(document.createTextNode(' '));
    });
    if (!reduce) {
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          $$('.ch', split).forEach(function (s) { s.classList.remove('hid'); });
        });
      });
    }
  }

  // ---------- 4. Spotlight + subtle 3D tilt ----------
  if (fine && !reduce) {
    $$('.spot').forEach(function (card) {
      card.addEventListener('mousemove', function (e) {
        var r = card.getBoundingClientRect();
        var x = e.clientX - r.left, yy = e.clientY - r.top;
        card.style.setProperty('--sx', x + 'px');
        card.style.setProperty('--sy', yy + 'px');
        var rx = -((yy - r.height / 2) / (r.height / 2)) * 3;
        var ry = ((x - r.width / 2) / (r.width / 2)) * 3;
        card.style.transform = 'perspective(1000px) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg)';
      });
      card.addEventListener('mouseleave', function () { card.style.transform = ''; });
    });
  }

  // ---------- 5. Magnetic buttons ----------
  if (fine && !reduce) {
    $$('.btn-primary, .btn-outline, .btn-cta').forEach(function (b) {
      b.addEventListener('mousemove', function (e) {
        var r = b.getBoundingClientRect();
        var x = (e.clientX - (r.left + r.width / 2)) * 0.18;
        var yy = (e.clientY - (r.top + r.height / 2)) * 0.18;
        b.style.transform = 'translate(' + x.toFixed(1) + 'px,' + yy.toFixed(1) + 'px)';
      });
      b.addEventListener('mouseleave', function () { b.style.transform = ''; });
    });
  }

  // ---------- 6. Mobile menu ----------
  var menuBtn = $('.menu-btn');
  var mobile = $('.mobile-nav');
  if (menuBtn && mobile) {
    menuBtn.addEventListener('click', function () {
      var open = mobile.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', String(open));
      menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
  }

  // ---------- 7. Page transition curtain ----------
  var curtain = $('.curtain');
  $$('a[data-nav]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (!curtain || e.metaKey || e.ctrlKey || e.shiftKey) return;
      var href = a.getAttribute('href');
      if (!href || href.indexOf('#') === 0) return;
      e.preventDefault();
      if (reduce) { window.location.href = href; return; }
      curtain.classList.add('on');
      setTimeout(function () { window.location.href = href; }, 380);
    });
  });

  // ---------- 8. Case study modal (real projects only) ----------
  var CASES = {
    intro: {
      code: 'CASE 01 / VIDEO',
      title: 'Pantsuite Professionals Intro & Outro',
      category: 'Video',
      summary: 'Intro and outro animations for a professional brand video, designed to open and close the piece with a clean, consistent brand presence.',
      tags: ['Video', 'Motion', 'Intro & outro'],
      url: 'https://www.behance.net/gallery/259410821/Pantsuite-Professionals-Intro-Outro',
      service: 'Video Editing'
    },
    ai: {
      code: 'CASE 02 / SOCIAL MEDIA',
      title: 'Is Your Company Ready for AI?',
      category: 'Social media',
      summary: 'A thought-leadership social post on preparing a business for AI, designed to be read quickly and shared easily.',
      tags: ['Social media', 'Typography', 'Layout'],
      url: 'https://www.behance.net/gallery/259410157/Is-your-company-ready-for-AI-post',
      service: 'Graphic Design'
    },
    carousel: {
      code: 'CASE 03 / SOCIAL MEDIA',
      title: 'Carousel Design',
      category: 'Social media',
      summary: 'A multi-slide carousel designed to be read from start to finish, with a consistent grid and clear progression from slide to slide.',
      tags: ['Social media', 'Carousel', 'Layout'],
      url: 'https://www.behance.net/gallery/259410319/carousel-Design',
      service: 'Graphic Design'
    }
  };

  var lastFocus = null;
  function openModal(key) {
    var c = CASES[key];
    if (!c) return;
    lastFocus = document.activeElement;
    var tags = c.tags.map(function (t) { return '<span>' + t + '</span>'; }).join('');
    var wrap = document.createElement('div');
    wrap.className = 'modal';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', c.title);
    wrap.innerHTML =
      '<div class="modal-card">' +
        '<div class="modal-top"><span class="code">' + c.code + '</span>' +
        '<button class="modal-close" type="button" aria-label="Close case study">✕</button></div>' +
        '<h3>' + c.title + '</h3>' +
        '<div class="blk"><h4>Category</h4><p>' + c.category + '</p></div>' +
        '<div class="blk"><h4>Summary</h4><p>' + c.summary + '</p></div>' +
        '<div class="tags">' + tags + '</div>' +
        '<div class="mfoot">' +
          '<a class="btn btn-outline" href="' + c.url + '" target="_blank" rel="noopener">View on Behance →</a>' +
          '<a class="btn btn-primary" href="contact.html?service=' + encodeURIComponent(c.service) + '" data-nav>Build something similar →</a>' +
        '</div>' +
      '</div>';
    document.body.appendChild(wrap);
    document.body.style.overflow = 'hidden';
    var close = $('.modal-close', wrap);
    close.focus();
    close.addEventListener('click', closeModal);
    wrap.addEventListener('click', function (e) { if (e.target === wrap) closeModal(); });
    $$('a[data-nav]', wrap).forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        if (!curtain) { window.location.href = a.getAttribute('href'); return; }
        curtain.classList.add('on');
        setTimeout(function () { window.location.href = a.getAttribute('href'); }, 380);
      });
    });
  }
  function closeModal() {
    var m = $('.modal');
    if (m) m.remove();
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeModal();
  });
  $$('[data-case]').forEach(function (row) {
    row.addEventListener('click', function (e) {
      e.preventDefault();
      openModal(row.getAttribute('data-case'));
    });
    row.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openModal(row.getAttribute('data-case')); }
    });
  });

  // ---------- 9. Contact form ----------
  var form = $('#contact-form');
  if (form) {
    // Preselect a service when arriving from "Build something similar"
    var params = new URLSearchParams(window.location.search);
    var preset = params.get('service');
    var chips = $$('.chip');
    chips.forEach(function (c) {
      c.addEventListener('click', function () {
        c.setAttribute('aria-pressed', String(c.getAttribute('aria-pressed') !== 'true'));
      });
      if (preset && c.getAttribute('data-service') === preset) c.setAttribute('aria-pressed', 'true');
    });

    function setErr(input, msg) {
      var field = input.closest('.field');
      var out = $('.field-error', field);
      field.classList.toggle('invalid', !!msg);
      if (out) out.textContent = msg || '';
      return !msg;
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = form.elements.name, email = form.elements.email, msg = form.elements.message;
      var ok = true;
      ok = setErr(name, name.value.trim().length < 2 ? 'Please enter your name.' : '') && ok;
      ok = setErr(email, !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim()) ? 'Please enter a valid email address.' : '') && ok;
      ok = setErr(msg, msg.value.trim().length < 10 ? 'Tell us a little more about the project.' : '') && ok;
      if (!ok) return;

      var services = chips.filter(function (c) { return c.getAttribute('aria-pressed') === 'true'; })
        .map(function (c) { return c.getAttribute('data-service'); });
      var budget = form.elements.budget.value || 'Not specified';
      var subject = 'Project inquiry' + (services.length ? ': ' + services.join(', ') : '');
      var body = [
        'Name: ' + name.value.trim(),
        'Email: ' + email.value.trim(),
        'Company: ' + (form.elements.company.value.trim() || 'Not given'),
        'Services: ' + (services.join(', ') || 'Not specified'),
        'Budget: ' + budget,
        '',
        msg.value.trim()
      ].join('\n');
      var mailto = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);

      form.hidden = true;
      var confirm = $('#contact-confirm');
      var link = $('a', confirm);
      link.setAttribute('href', mailto);
      confirm.hidden = false;
      confirm.focus && confirm.setAttribute('tabindex', '-1');
      confirm.focus && confirm.focus({ preventScroll: true });
    });
  }

  // ---------- 10. Reveal on scroll ----------
  var rv = $$('.rv');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    rv.forEach(function (el) { io.observe(el); });
  } else {
    rv.forEach(function (el) { el.classList.add('in'); });
  }
})();
