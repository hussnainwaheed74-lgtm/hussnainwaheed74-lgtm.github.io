(function () {
  'use strict';

  const form = document.getElementById('contract-form');
  if (!form || !window.jspdf) return;
  const { jsPDF } = window.jspdf;

  const FIRM = {
    name: 'Hussnain Waheed (trading as Technologia Studio)',
    email: 'hussnainwaheed74@gmail.com',
    phone: '+92 303 5169558',
    instagram: '@technologia.studio'
  };

  // ---------- Validation ----------
  function markField(el, ok) {
    if (el.type === 'checkbox') {
      el.closest('.check').classList.toggle('invalid', !ok);
    } else {
      el.closest('.field').classList.toggle('invalid', !ok);
    }
    return ok;
  }

  function validate() {
    let valid = true;
    let first = null;
    form.querySelectorAll('[required]').forEach((el) => {
      let ok = true;
      if (el.type === 'checkbox') ok = el.checked;
      else if (el.type === 'email') ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value.trim());
      else if (el.id === 'projectDescription') ok = el.value.trim().length >= 20;
      else if (el.id === 'totalFee') ok = Number(el.value) > 0;
      else ok = el.value.trim().length > 0;
      markField(el, ok);
      if (!ok) { valid = false; if (!first) first = el; }
    });
    if (first) first.focus();
    return valid;
  }

  form.querySelectorAll('input, select, textarea').forEach((el) => {
    el.addEventListener('input', () => { if (el.closest('.field')) el.closest('.field').classList.remove('invalid'); });
    el.addEventListener('change', () => {
      if (el.type === 'checkbox') el.closest('.check')?.classList.remove('invalid');
    });
  });

  // ---------- PDF helpers ----------
  const PAGE_H = 842, MARGIN = 56, TEXT_W = 595 - MARGIN * 2, BOTTOM = 790;

  function buildPdf(d, ref) {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    let y = 64;

    const ensure = (h) => {
      if (y + h > BOTTOM) { doc.addPage(); y = 64; }
    };
    const para = (text, size = 10.5, style = 'normal', gap = 6) => {
      doc.setFont('helvetica', style);
      doc.setFontSize(size);
      doc.splitTextToSize(String(text), TEXT_W).forEach((line) => {
        ensure(size * 1.5);
        doc.text(line, MARGIN, y);
        y += size * 1.45;
      });
      y += gap;
    };
    const heading = (text) => { y += 10; ensure(40); para(text, 12, 'bold', 4); };
    const kv = (label, value) => para(`${label}: ${value || '-'}`, 10.5, 'normal', 2);

    // Title block
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.text('PROJECT AGREEMENT', MARGIN, y);
    y += 26;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(107, 111, 118);
    doc.text(`Reference: ${ref}     Date: ${d.signDate}`, MARGIN, y);
    doc.setTextColor(11, 13, 16);
    y += 22;
    doc.setDrawColor(221, 216, 204);
    doc.line(MARGIN, y, 595 - MARGIN, y);
    y += 18;

    heading('Parties');
    para('Service provider:', 10.5, 'bold', 2);
    kv('Name', FIRM.name);
    kv('Email', FIRM.email);
    kv('Phone / WhatsApp', FIRM.phone);
    para('Client:', 10.5, 'bold', 2);
    kv('Name', d.clientName);
    kv('Company or brand', d.clientCompany);
    kv('Email', d.clientEmail);
    kv('Phone / WhatsApp', d.clientPhone);
    kv('Country', d.clientCountry);

    heading('1. Scope of work');
    kv('Service', d.service);
    para('Project description:', 10.5, 'bold', 2);
    para(d.projectDescription, 10.5, 'normal', 4);
    para('Deliverables:', 10.5, 'bold', 2);
    para(d.deliverables, 10.5, 'normal', 4);
    kv('Revision rounds included', `${d.revisions}`);
    para('Any work beyond the deliverables listed above is quoted separately and agreed in writing before it begins.', 10.5, 'normal', 4);

    heading('2. Fee and payment');
    kv('Total project fee', `USD ${d.totalFee}`);
    kv('Deposit due before work starts', `${d.depositPct}% = USD ${d.deposit}`);
    kv('Balance due before final files are released', `USD ${d.balance}`);
    kv('Payment method', d.paymentMethod);
    para('Work begins once the deposit is received. Final source and delivery files are released once the balance is paid. If a payment is more than 14 days late, work may be paused until it is received.', 10.5, 'normal', 4);

    heading('3. Timeline');
    kv('Expected start', d.startDate);
    kv('Expected delivery', d.deliveryDate);
    para('Client feedback is needed within 5 working days of each review. Delays in feedback or content may move the delivery date, and the provider will confirm any change in writing.', 10.5, 'normal', 4);

    heading('4. Revisions');
    para(`The fee includes ${d.revisions} round(s) of revisions on each deliverable. A revision means a change to the agreed brief. New concepts or changes to the scope are additional work and are quoted separately.`, 10.5, 'normal', 4);

    heading('5. Client responsibilities');
    para('The client provides the logos, brand assets, text, footage and feedback needed to complete the work, and confirms approvals in writing (email or WhatsApp).', 10.5, 'normal', 4);

    heading('6. Ownership and usage');
    para('Full rights to the final deliverables transfer to the client once the full fee is paid. Fonts, stock assets and third-party materials keep their own licences, and the client is responsible for using them within those licences.', 10.5, 'normal', 4);
    para(d.portfolioOk
      ? 'The provider may show the work in its portfolio and on its social media channels.'
      : 'The client has asked that this work is kept private. The provider will not publish it without written permission.', 10.5, 'normal', 4);

    heading('7. Cancellation');
    para('The deposit is non-refundable once work has begun. If the project is cancelled, the client pays for all work completed up to that point, and any deposit is credited against that amount.', 10.5, 'normal', 4);

    heading('8. Confidentiality');
    para('Each party keeps the other party\'s private business information confidential and uses it only for this project.', 10.5, 'normal', 4);

    heading('9. Liability');
    para('The provider\'s total liability under this agreement is limited to the fees the client has paid under it. The provider is not liable for indirect or consequential losses, such as lost profit or lost sales.', 10.5, 'normal', 4);

    heading('10. Governing law');
    para('This agreement is governed by the laws of Pakistan. Both parties will first try to resolve any dispute by discussion.', 10.5, 'normal', 4);

    heading('11. Acceptance');
    para('By typing their names below, both parties agree to the terms of this agreement.', 10.5, 'normal', 10);
    ensure(120);
    doc.setDrawColor(11, 13, 16);
    doc.line(MARGIN, y + 36, MARGIN + 220, y + 36);
    doc.line(595 - MARGIN - 220, y + 36, 595 - MARGIN, y + 36);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(16);
    doc.text(FIRM.name.split(' (')[0], MARGIN, y + 30);
    doc.text(d.signName, 595 - MARGIN - 220, y + 30);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(107, 111, 118);
    doc.text('Service provider', MARGIN, y + 50);
    doc.text(`Client: ${d.clientName}`, 595 - MARGIN - 220, y + 50);
    doc.text(`Date: ${d.signDate}`, MARGIN, y + 64);
    doc.text(`Date: ${d.signDate}`, 595 - MARGIN - 220, y + 64);

    // Footer on every page
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(107, 111, 118);
      doc.text(`Technologia Studio  |  ${ref}  |  Page ${i} of ${pages}`, MARGIN, PAGE_H - 30);
      doc.text('Template agreement. Please review before signing.', 595 - MARGIN, PAGE_H - 30, { align: 'right' });
    }
    return doc;
  }

  // ---------- Submit ----------
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!validate()) return;

    const get = (name) => form.elements[name].value.trim();
    const fee = Number(get('totalFee'));
    const pct = Number(get('depositPct'));
    const deposit = Math.round(fee * pct / 100);

    const data = {
      clientName: get('clientName'),
      clientCompany: get('clientCompany'),
      clientEmail: get('clientEmail'),
      clientPhone: get('clientPhone'),
      clientCountry: get('clientCountry'),
      service: get('service'),
      projectDescription: get('projectDescription'),
      deliverables: get('deliverables'),
      revisions: get('revisions'),
      totalFee: fee,
      depositPct: pct,
      deposit: deposit,
      balance: fee - deposit,
      paymentMethod: get('paymentMethod'),
      startDate: get('startDate'),
      deliveryDate: get('deliveryDate'),
      portfolioOk: form.elements['portfolioOk'].checked,
      signName: get('signName'),
      signDate: get('signDate')
    };

    const now = new Date();
    const stamp = now.toISOString().slice(0, 10).replace(/-/g, '');
    const ref = `TS-${stamp}-${Math.floor(1000 + Math.random() * 9000)}`;

    const doc = buildPdf(data, ref);
    const safeName = data.clientName.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'client';
    doc.save(`Project-Agreement-${safeName}-${ref}.pdf`);

    document.getElementById('done').classList.add('show');
  });
})();
