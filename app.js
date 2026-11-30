/* =========================================================
   JobAlert Portal – shared data layer + public site logic
   Data is stored in the browser (localStorage) under JP_KEY.
   Expiry is computed from "lastDate" every time a page loads,
   so expired vacancies move to "Old Jobs" automatically.
   ========================================================= */
const JP = (() => {
  const KEY = 'jp_jobs_v2', OLD_KEY = 'jp_jobs_v1'; // v2 = real listings; v1 demo data is migrated (see loadAll)
  const DEMO_TITLES = new Set(['SSC CGL 2026 – Combined Graduate Level Examination', 'RRB Group D 2026 – 32,000 Posts', 'State Teacher Recruitment 2026 – PRT / TGT / PGT', 'UPSC Engineering Services (ESE) 2026', 'State Police Constable Recruitment 2026', 'IBPS PO / MT 2026', 'SSC GD Constable Admit Card 2026', 'RRB NTPC Result 2026', 'State PSC Prelims Answer Key 2026', 'CUET PG 2026 Syllabus & Exam Pattern', 'State University UG/PG Admission 2026', 'Postal Circle GDS Recruitment 2026', 'NABARD Grade A Officer 2026', 'ITI Apprentice Training 2026']);
  const SITE = { name: 'Career Group', ver: '2.0', tagline: 'Latest Government Jobs, Admit Cards & Results' };

  const CATS = [
    { id: 'job',       label: 'Latest Jobs', icon: '💼', color: 'var(--c-job)' },
    { id: 'admit',     label: 'Admit Card',  icon: '🎫', color: 'var(--c-admit)' },
    { id: 'result',    label: 'Results',     icon: '🏆', color: 'var(--c-result)' },
    { id: 'answer',    label: 'Answer Key',  icon: '🗝️', color: 'var(--c-answer)' },
    { id: 'syllabus',  label: 'Syllabus',    icon: '📘', color: 'var(--c-syllabus)' },
    { id: 'admission', label: 'Admission',   icon: '🎓', color: 'var(--c-admission)' }
  ];
  const QUALS = ['8th Pass','10th Pass','12th Pass','ITI','Diploma','Graduate','B.Tech/B.E','B.Ed','D.El.Ed','Post Graduate','M.Tech/M.E','MBA','CA/CMA','Any Qualification'];
  const QUICK_QUALS = ['10th Pass','12th Pass','ITI','Diploma','Graduate','B.Tech/B.E','Post Graduate'];

  /* ---------- helpers ---------- */
  const pad = n => String(n).padStart(2, '0');
  const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => toISO(new Date());
  const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return toISO(d); };
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
  const fmt = s => s ? parse(s).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const cat = id => CATS.find(c => c.id === id) || CATS[0];
  const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '';

  /* ---------- types, fees, age helpers ---------- */
  const TYPES = {
    job:       { applyLabel: 'Apply Online', howTitle: 'How to Apply', lastLabel: 'Last Date to Apply', kvLast: 'Last Date', lastHint: 'Moves to Old Jobs automatically after this date.', postsTitle: 'Post & Vacancy Details', rowName: 'Post name', hint: 'Recruitment notification: posts, education, age, vacancies and category-wise fee.', show: ['start', 'fee', 'salary', 'age', 'posts', 'select', 'how'] },
    admit:     { applyLabel: 'Download Admit Card', howTitle: 'How to Download Admit Card', lastLabel: 'Show until (exam / valid-till date)', kvLast: 'Valid Till', lastHint: 'Moves to Old Jobs after this date. Leave empty to keep it live.', hint: 'Admit card / hall ticket: release date, exam date and download link.', show: ['admit', 'exam', 'how'] },
    result:    { applyLabel: 'Check Result', howTitle: 'How to Check Result', lastLabel: 'Show until (optional)', kvLast: 'Valid Till', lastHint: 'Leave empty to keep it live until you move it to Old Jobs.', hint: 'Result: stage, declared date, result link and cut-off / merit list.', show: ['stage', 'result', 'how'] },
    answer:    { applyLabel: 'Download Answer Key', howTitle: 'How to Raise Objection', lastLabel: 'Objection last date', kvLast: 'Objection Last Date', lastHint: 'Moves to Old Jobs after this date.', hint: 'Answer key: provisional / final, objection window and key link.', show: ['answer', 'exam', 'how'] },
    syllabus:  { applyLabel: 'Download Syllabus', howTitle: 'How to Download', lastLabel: 'Show until (optional)', kvLast: 'Valid Till', lastHint: 'Leave empty to keep it live.', hint: 'Syllabus: exam name, pattern / topics and PDF link.', show: ['syllabus', 'exam'] },
    admission: { applyLabel: 'Apply Online', howTitle: 'How to Apply', lastLabel: 'Last Date to Apply', kvLast: 'Last Date', lastHint: 'Moves to Old Jobs automatically after this date.', postsTitle: 'Courses & Eligibility', rowName: 'Course name', hint: 'Admission: courses, eligibility, session and category-wise fee.', show: ['start', 'fee', 'age', 'posts', 'select', 'how', 'admission'] }
  };
  const FEE_KEYS = [['gen', 'General / UR', 'Gen'], ['obc', 'OBC (NCL)', 'OBC'], ['ews', 'EWS', 'EWS'], ['sc', 'SC', 'SC'], ['st', 'ST', 'ST'], ['women', 'Women / Girls', 'Women'], ['ph', 'PwBD / PH', 'PwBD'], ['exs', 'Ex-Serviceman', 'Ex-SM']];
  const VAC_KEYS = [['ur', 'UR'], ['ews', 'EWS'], ['obc', 'OBC'], ['sc', 'SC'], ['st', 'ST']];
  const fmtFee = v => { v = String(v ?? '').trim(); if (!v) return ''; if (/^\d+(\.\d+)?$/.test(v)) return Number(v) === 0 ? 'Free' : '₹' + Number(v).toLocaleString('en-IN'); return v; };
  const FEE_DISP = { gen: 'General', obc: 'OBC', ews: 'EWS', sc: 'SC', st: 'ST', women: 'Women / Girls', ph: 'PwBD', exs: 'Ex-Serviceman' };
  // categories paying the same fee are grouped into one row
  function feeRows(j) {
    if (!j.fees) return [];
    const g = new Map();
    FEE_KEYS.forEach(k => { const v = fmtFee(j.fees[k[0]]); if (v) g.set(v, [...(g.get(v) || []), FEE_DISP[k[0]]]); });
    return [...g].map(([v, ls]) => [ls.join(', '), v]);
  }
  function feeSummary(fees) {
    const g = new Map();
    FEE_KEYS.forEach(k => { const v = fmtFee(fees && fees[k[0]]); if (v) g.set(v, [...(g.get(v) || []), k[2]]); });
    return [...g].map(([v, ls]) => `${ls.join('/')} ${v}`).join(' · ');
  }
  const ageText = p => (p.ageMin && p.ageMax) ? `${p.ageMin} – ${p.ageMax} yrs` : p.ageMin ? `Min ${p.ageMin} yrs` : p.ageMax ? `Max ${p.ageMax} yrs` : (p.age || '');
  // multi-line education text -> bullets / numbered list / paragraph
  function fmtLines(text, style) {
    const lines = String(text || '').split('\n').map(x => x.trim()).filter(Boolean);
    if (!lines.length) return '';
    if (lines.length === 1) return `<div class="qd">${esc(lines[0])}</div>`;
    if (style === 'para') return `<div class="qd">${esc(lines.join(' '))}</div>`;
    const tag = style === 'number' ? 'ol' : 'ul';
    return `<${tag} class="qd-list">${lines.map(l => `<li>${esc(l)}</li>`).join('')}</${tag}>`;
  }

  /* ---------- storage ---------- */
  /* ---------- default listings (real notifications, researched 29 Nov 2026) ---------- */
  function seed() {
    const at = d => new Date(d + 'T10:00:00+05:30').getTime();
    const mk = (title, org, category, o) => ({
      id: uid(), title, org, category, parentId: '', status: 'published', archived: false, featured: false,
      state: 'All India', startDate: '', lastDate: '', fee: '', fees: {}, salary: '', description: '', howto: '', selection: '',
      applyLink: '', notifLink: '', notifLinkHi: '', officialSite: '', dates: [], posts: [],
      createdAt: at(o.posted), updatedAt: at(o.posted), ...o
    });
    const P = (name, vacancies, qualification, o = {}) => ({ name, vacancies, qualification, qualDetail: '', qualStyle: 'bullet', ageMin: '', ageMax: '', age: '', pay: '', vac: {}, ...o });
    const L = (...a) => a.join('\n');
    const D = (label, date) => ({ label, date });

    return [
      /* ================= LATEST JOBS ================= */
      mk('Bank of Baroda Recruitment 2026 – 837 Wealth Management (WMS) Posts', 'Bank of Baroda', 'job', {
        posted: '2026-11-25', featured: true, startDate: '2026-11-04', lastDate: '2026-12-07',
        description: 'Bank of Baroda has invited online applications for 837 posts in its Wealth Management Services (WMS) department (Advt. No. BOB/HRM/REC/ADVT/2026/20). The last date to apply and pay the fee was extended to 7 December 2026.',
        fees: { gen: '850', obc: '850', ews: '850', sc: '175', st: '175', ph: '175', exs: '175', women: '175', mode: 'Online (payment gateway charges extra)', note: 'Fee is inclusive of GST and is non-refundable.' },
        ageNote: 'Age limit differs by post – see the post-wise table.',
        posts: [
          P('Group Head (AVP II)', 8, 'Graduate', { ageMin: 35, ageMax: 50, qualDetail: L('Graduation in any discipline (PG / MBA / CFP / CFA preferred)', 'NISM / IRDA certifications', 'Minimum 12 years post-qualification experience as Relationship Manager in Wealth Management (at least 5 years as Team Lead)') }),
          P('Head Investment (AVP II)', 1, 'Graduate', { ageMin: 35, ageMax: 50, qualDetail: L('Graduation in any discipline with relevant certifications', 'Minimum 10 years investment-related experience (at least 5 years in senior leadership)') }),
          P('Territory Head (AVP I)', 35, 'Graduate', { ageMin: 28, ageMax: 42, qualDetail: L('Graduation in any discipline with preferred certifications', 'Minimum 8 years as Relationship Manager in Wealth Management') }),
          P('Investment Product Manager (AVP I)', 2, 'Graduate', { ageMin: 26, ageMax: 45, qualDetail: L('Graduation in any discipline with certifications', 'Minimum 5 years as Relationship Manager (at least 3 years as Investment Counsellor)') }),
          P('Senior Relationship Manager (Deputy Manager)', 791, 'Graduate', { ageMin: 24, ageMax: 35, qualDetail: L('Graduation in any discipline', 'NISM / IRDA certifications', 'Minimum 3 years as Relationship Manager in Wealth Management') })
        ],
        selection: L('Application scrutiny and shortlisting', 'Online test (if conducted)', 'Psychometric test or other suitable test', 'Personal interview'),
        howto: L('Open the Bank of Baroda website and go to Career, then Current Opportunities.', 'Read Advt. No. BOB/HRM/REC/ADVT/2026/20 carefully and check your eligibility for the post.', 'Register and fill in the online application form.', 'Upload the required documents and pay the application fee online.', 'Submit the form and keep a printout for future reference.'),
        applyLink: 'https://bankappsweb.bankofbaroda.bank.in/BobRecruitment/', officialSite: 'https://www.bankofbaroda.bank.in'
      }),

      mk('NLC India GET Recruitment 2026 – 143 Graduate Executive Trainee Posts (GATE 2025)', 'NLC India Limited', 'job', {
        posted: '2026-11-13', startDate: '2026-11-13', lastDate: '2026-12-14', salary: '₹50,000 – ₹1,60,000 (Grade E-2)',
        description: 'NLC India Limited (Advt. No. 10/2026) invites applications for Graduate Executive Trainees in Mechanical, Electrical, Civil and Mining disciplines through valid GATE 2025 scores. Training period is 1 year; approximate annual CTC is ₹14.50 lakh.',
        dates: [D('Fee payment last date', '2026-12-14'), D('Final submission (registered and paid candidates)', '2026-12-16')],
        fees: { gen: '854', obc: '854', ews: '854', sc: '354', st: '354', ph: '354', exs: '354' },
        ageAsOn: '2026-11-01', ageNote: 'Upper age limit: UR 30 yrs, OBC-NCL 33 yrs, SC/ST 35 yrs. PwBD and Ex-Servicemen as per rules.',
        posts: [
          P('Graduate Executive Trainee – Mechanical', 66, 'B.Tech/B.E', { ageMin: 18, ageMax: 30, qualDetail: L('B.E. / B.Tech in Mechanical Engineering', 'Valid GATE 2025 score in paper ME', 'Minimum 60% marks (UR / EWS / OBC-NCL) or 50% (SC / ST)') }),
          P('Graduate Executive Trainee – Electrical', 44, 'B.Tech/B.E', { ageMin: 18, ageMax: 30, qualDetail: L('B.E. / B.Tech in Electrical Engineering', 'Valid GATE 2025 score in paper EE', 'Minimum 60% marks (UR / EWS / OBC-NCL) or 50% (SC / ST)') }),
          P('Graduate Executive Trainee – Civil', 23, 'B.Tech/B.E', { ageMin: 18, ageMax: 30, qualDetail: L('B.E. / B.Tech in Civil Engineering', 'Valid GATE 2025 score in paper CE', 'Minimum 60% marks (UR / EWS / OBC-NCL) or 50% (SC / ST)') }),
          P('Graduate Executive Trainee – Mining', 10, 'B.Tech/B.E', { ageMin: 18, ageMax: 30, qualDetail: L('B.E. / B.Tech in Mining Engineering', 'Valid GATE 2025 score in paper MN', 'Minimum 60% marks (UR / EWS / OBC-NCL) or 50% (SC / ST)') })
        ],
        selection: L('Shortlisting based on GATE 2025 score', 'Personal interview (date to be announced)', 'Document verification', 'Medical examination'),
        howto: L('Open the NLC India careers page and find Advt. No. 10/2026.', 'Check that you hold a valid GATE 2025 score in the paper for your discipline.', 'Register and complete the online application form.', 'Pay the application fee online before 14 December 2026.', 'Submit the form by the final submission date and keep a printout.'),
        applyLink: 'https://web.nlcindia.in', officialSite: 'https://www.nlcindia.in'
      }),

      mk('DSSSB Recruitment 2026 (Adv. 06/2026) – 1,260 Junior Engineer (Electrical) & MTS Posts', 'Delhi Subordinate Services Selection Board (DSSSB)', 'job', {
        posted: '2026-11-13', state: 'Delhi', startDate: '2026-11-12', lastDate: '2026-12-11',
        description: 'DSSSB Advertisement 06/2026 covers 185 Junior Engineer (Electrical) posts and 1,075 Multi-Tasking Staff (MTS) posts. JE (Electrical) vacancies by department: NDMC 67, Delhi Transco Limited 75, MCD 26, DUSIB 14, DAMB 3. Exam dates will be announced later.',
        fees: { gen: '100', sc: '0', st: '0', ph: '0', exs: '0', women: '0', mode: 'Online via SBI ePay', note: 'Women, SC, ST, PwBD and eligible Ex-Servicemen are exempted. For any other category, check the official advertisement.' },
        ageNote: 'JE: typically 18 – 32 years; MTS: 18 – 27 years, with relaxation as per rules. Check the advertisement for post-wise limits.',
        posts: [
          P('Junior Engineer (Electrical)', 185, 'B.Tech/B.E', { ageMin: 18, ageMax: 32, pay: 'Level 6 (Level 8 in Delhi Transco)', qualDetail: L('Degree in Electrical Engineering', 'Diploma with 2 years experience is accepted where the department requires it') }),
          P('Multi-Tasking Staff (MTS)', 1075, '10th Pass', { ageMin: 18, ageMax: 27, pay: 'Level 1', qualDetail: 'Class 10 pass' })
        ],
        selection: L('Junior Engineer: two-tier technical examination (Tier I qualifying, Tier II for merit)', 'MTS: single-tier general test – 200 questions in 2 hours (reasoning, maths, general awareness, Hindi, English)', 'Negative marking and minimum qualifying marks as notified'),
        howto: L('Open the DSSSB website and go to Apply Online.', 'Register or log in and select the post code for your post.', 'Fill in the application form and upload photo, signature and documents.', 'Pay the fee (if applicable) through SBI ePay.', 'Submit the application and keep a printout.'),
        applyLink: 'https://dsssb.delhi.gov.in', officialSite: 'https://dsssb.delhi.gov.in'
      }),

      mk('RRC Northern Railway Act Apprentice Recruitment 2026 – 4,651 Posts', 'Railway Recruitment Cell, Northern Railway', 'job', {
        posted: '2026-11-09', featured: true, state: 'Northern Railway', startDate: '2026-11-11', lastDate: '2026-12-11', fee: '₹100',
        description: 'Northern Railway has invited online applications for 4,651 Act Apprentice posts across various divisions and units. The merit list is expected in February 2027. Stipend and trade-wise vacancies are given in the official notification.',
        ageAsOn: '2026-12-11', ageNote: 'Candidate should not have completed 24 years on 11 December 2026. Relaxation for reserved categories as per Government rules.',
        posts: [P('Act Apprentice (various trades and divisions)', 4651, '10th Pass', { ageMin: 15, ageMax: 24, qualDetail: L('Class 10 (Matriculation or equivalent) with minimum 50% aggregate marks', 'ITI certificate in the relevant trade (NCVT / SCVT)') })],
        selection: L('Scrutiny of applications and merit list as per the official notification', 'Document verification of shortlisted candidates'),
        howto: L('Open rrcnr.org and go to the Act Apprentice 2026 online application link.', 'Register with your basic details and mobile number.', 'Fill in the form with 10th marks and ITI trade details.', 'Upload photo, signature and documents, then pay the fee.', 'Submit the form and keep a printout.'),
        applyLink: 'https://www.rrcnr.org', officialSite: 'https://www.rrcnr.org'
      }),

      mk('UKSSSC Police Constable & Other Uniformed Posts 2026 (Adv. 84/2026) – 1,694 Vacancies', 'Uttarakhand Subordinate Service Selection Commission (UKSSSC)', 'job', {
        posted: '2026-11-17', state: 'Uttarakhand', startDate: '2026-11-25', lastDate: '2026-12-25', salary: '₹21,700 – ₹69,100 (Pay Level 3)',
        description: 'UKSSSC has published Advertisement No. 84/2026 for 1,694 uniformed posts including Police Constable, Fireman, Forest Guard, Jail Warder and more. Fee details are not listed in the summary sources – read the official advertisement before paying.',
        dates: [D('Application correction window opens', '2026-12-28'), D('Application correction window closes', '2026-12-30'), D('Written exam (tentative)', '2027-04-04')],
        ageNote: 'Age limit is post-specific – see Advertisement No. 84/2026. Relaxation as per applicable Government rules.',
        posts: [
          P('District Police Constable (Male)', 464, '12th Pass'), P('PAC / IRB Constable (Male)', 284, '12th Pass'), P('District Police Constable (Female)', 238, '12th Pass'),
          P('Fireman (Male / Female)', 201, '12th Pass'), P('Forest Guard', 171, '12th Pass'), P('Special Tiger Guard', 75, '12th Pass'),
          P('Jail Warder (Male)', 117, '12th Pass'), P('Jail Warder (Female)', 27, '12th Pass'), P('Secretariat Guard', 54, '12th Pass'),
          P('Excise Constable', 45, '12th Pass'), P('Transport Constable', 18, '12th Pass')
        ],
        selection: L('Physical test', 'Written examination (tentatively 4 April 2027)'),
        howto: L('Open the UKSSSC website and go to Recruitment, then Notification.', 'Read Advertisement No. 84/2026 and check the age and physical standards for your post.', 'Complete the online application and upload documents.', 'Pay the applicable fee, if required.', 'Submit before 25 December 2026 and keep a printout.'),
        applyLink: 'https://sssc.uk.gov.in', notifLink: 'https://sssc.uk.gov.in/document-category/recuritment-notification/', officialSite: 'https://sssc.uk.gov.in'
      }),

      mk('RRB Isolated Categories Recruitment 2026 (CEN 09/2026) – 191 Posts', 'Railway Recruitment Boards (RRB)', 'job', {
        posted: '2026-11-05', startDate: '2026-11-05', lastDate: '2026-12-04',
        description: 'RRBs have invited applications for 191 posts in isolated categories under CEN No. 09/2026. Qualifications range from Class 12 (Physics and Chemistry) to postgraduate degrees depending on the post – read the CEN for post-wise eligibility.',
        dates: [D('Fee payment last date', '2026-12-06'), D('Application correction window opens', '2026-12-07'), D('Application correction window closes', '2026-12-16')],
        fees: { gen: '500', obc: '500', ews: '500', sc: '250', st: '250', ph: '250', women: '250', mode: 'Online', note: 'Refund after appearing in the Stage 1 CBT: ₹400 (General / OBC / EWS) and ₹250 (SC / ST / PwD / Female), as per the official conditions.' },
        ageAsOn: '2027-01-01', ageNote: 'Age 18 – 40 years depending on the post. Upper-age relaxation for reserved categories as per Government rules.',
        posts: [
          P('Junior Translator (Hindi)', 79, ''), P('Laboratory Assistant Grade III', 36, ''), P('Staff and Welfare Inspector', 27, ''),
          P('Public Prosecutor', 21, 'Graduate', { qualDetail: 'LLB degree with at least 5 years of advocacy experience' }),
          P('Chief Law Assistant', 17, ''), P('Senior Publicity Inspector', 8, ''), P('Scientific Assistant (Training)', 3, '')
        ],
        selection: L('Stage 1 Computer Based Test (CBT)', 'Post-specific selection assessments, where prescribed', 'Document verification of shortlisted candidates'),
        howto: L('Open the RRB application portal and register.', 'Select the post and fill in the application form.', 'Upload photo, signature and documents.', 'Pay the application fee by 6 December 2026.', 'Use the correction window (7 – 16 December 2026) if you need to edit details.'),
        applyLink: 'https://www.rrbapply.gov.in', officialSite: 'https://www.indianrailways.gov.in'
      }),

      mk('UPSSSC Inter Level Recruitment 2026 (Adv. 26-Exam/2026) – 1,784 Posts', 'Uttar Pradesh Subordinate Service Selection Commission (UPSSSC)', 'job', {
        posted: '2026-10-17', state: 'Uttar Pradesh', startDate: '2026-11-10', lastDate: '2026-12-01',
        description: 'UPSSSC invites applications for 1,784 Intermediate (12th) level posts. All posts need Intermediate or equivalent; some posts also need a CCC certificate or 3 years of agriculture experience. A valid UPSSSC PET 2025 scorecard is mandatory.',
        dates: [D('Fee reconciliation and application modification last date', '2026-12-08')],
        fees: { gen: '25', obc: '25', ews: '25', sc: '25', st: '25', ph: '25' },
        ageAsOn: '2026-07-01', ageNote: 'Minimum age 18 – 21 years and maximum age 30 – 40 years depending on the post. Relaxation as per UPSSSC rules.',
        posts: [
          P('Gram Panchayat Adhikari', 508, '12th Pass'), P('Gram Vikas Adhikari (Samaj Kalyan)', 525, '12th Pass'), P('Vanijya Kar Sangrah Amin', 235, '12th Pass'),
          P('Bhumi Arjan Amin', 187, '12th Pass'), P('Samaj Kalyan Paryavekshak', 137, '12th Pass'), P('Bhandar Pal evam Lipik', 118, '12th Pass'),
          P('Sahkari Krishi Paryavekshak', 50, '12th Pass'), P('Saraniyak', 14, '12th Pass'), P('Grihmata', 5, '12th Pass'),
          P('Farm Lipik', 2, '12th Pass'), P('Bhandar Pal evam Lipik (Special Selection)', 2, '12th Pass'), P('Bikri Karta', 1, '12th Pass')
        ],
        selection: L('Shortlisting based on UPSSSC PET 2025 score', 'Main written examination', 'Document verification and final merit list'),
        howto: L('Open the UPSSSC website and go to the Inter Level 26-Exam/2026 application link.', 'Log in with your PET 2025 registration details.', 'Fill in the form and choose your posts.', 'Pay the fee of ₹25 and upload your documents.', 'Submit before 1 December 2026 and complete any modification by 8 December 2026.'),
        applyLink: 'https://upsssc.gov.in', officialSite: 'https://upsssc.gov.in'
      }),

      /* ================= ADMIT CARDS ================= */
      mk('IBPS RRB Clerk (Office Assistant) Prelims Admit Card 2026 – CRP RRBs XV', 'Institute of Banking Personnel Selection (IBPS)', 'admit', {
        posted: '2026-11-28', featured: true, admitDate: '2026-11-28', examDate: '2026-12-06', lastDate: '2026-12-13',
        description: 'IBPS has released the call letter for the CRP RRBs-XV Office Assistant (Clerk) Preliminary exam. The exam is on 6, 12 and 13 December 2026 in four shifts a day. IBPS does not send call letters by post.',
        dates: [D('Prelims exam – day 2', '2026-12-12'), D('Prelims exam – day 3', '2026-12-13')],
        howto: L('Open ibps.in and go to CRP RRBs, then the Office Assistant admit card link.', 'Log in with your registration or roll number and password or date of birth.', 'Download the call letter and print it on A4 paper.', 'Carry the printout, a passport-size photo and a valid photo ID. Mobile phones and electronic items are not allowed.', 'Shift 1 reporting 8:00 AM (exam 9:05 – 9:50), Shift 2 reporting 10:15 AM (11:20 – 12:05), Shift 3 reporting 12:30 PM (1:35 – 2:20), Shift 4 reporting 2:45 PM (3:50 – 4:35). Confirm your own shift on the call letter.'),
        applyLink: 'https://www.ibps.in', officialSite: 'https://www.ibps.in'
      }),

      mk('RSSB CET Senior Secondary (12th Level) Admit Card 2026', 'Rajasthan Staff Selection Board (RSSB)', 'admit', {
        posted: '2026-11-26', state: 'Rajasthan', admitDate: '2026-11-26', examDate: '2026-12-01', lastDate: '2026-12-03',
        description: 'RSSB has released admit cards for the CET Senior Secondary Level 2026 exam, held offline (OMR) on 1, 2 and 3 December 2026. Shift timings seen: 10:00 AM – 12:30 PM and 3:00 PM – 5:30 PM. Confirm your date, shift and centre on your admit card.',
        dates: [D('Exam – last day', '2026-12-03')],
        howto: L('Open recruitment.rajasthan.gov.in or log in at sso.rajasthan.gov.in with your SSO ID and password.', 'Click Get Admit Card next to CET Senior Secondary Level 2026.', 'Carry your original photo ID card and a transparent blue ballpoint pen.', 'Do not bring watches, belts, jewellery or electronic devices to the exam centre.'),
        applyLink: 'https://recruitment.rajasthan.gov.in', officialSite: 'https://sso.rajasthan.gov.in'
      }),

      mk('IBPS RRB PO (Officer Scale-I) Prelims Admit Card 2026 – CRP RRBs XV', 'Institute of Banking Personnel Selection (IBPS)', 'admit', {
        posted: '2026-11-09', admitDate: '2026-11-09', examDate: '2026-11-21', lastDate: '2026-11-22',
        description: 'Call letter for the CRP RRBs-XV Officer Scale-I (PO) Preliminary exam. The exam was held on 21 and 22 November 2026, so this entry is kept for reference.',
        dates: [D('Prelims exam – day 2', '2026-11-22')],
        howto: L('Open ibps.in and go to CRP RRBs.', 'Open the Officer Scale-I admit card link and log in.', 'Download and print the call letter.', 'Carry the printout, photo ID and photocopy of the ID, and passport-size photographs.'),
        applyLink: 'https://www.ibps.in', officialSite: 'https://www.ibps.in'
      }),

      /* ================= RESULTS ================= */
      mk('RRB Group D Result 2026 (CEN 09/2025) – CBT Result & Zone-wise Cut-off Declared', 'Railway Recruitment Boards (RRB)', 'result', {
        posted: '2026-11-12', featured: true, stage: 'CBT Result & Cut-off', resultDate: '2026-11-12',
        description: 'RRBs have declared the Level 1 CBT result for 22,195 posts (CEN 09/2025). Zone-wise PDFs list the roll numbers shortlisted for the Physical Efficiency Test (PET), and category-wise cut-off marks have been released zone-wise. PET schedules and admit cards will be released by the respective RRBs.',
        dates: [D('CBT held from', '2026-08-03'), D('CBT held till', '2026-08-25')],
        howto: L('Open the website of the RRB you applied to.', 'Open the CEN 09/2025 Level 1 result link.', 'Download the PDF for your RRB and search for your roll number.', 'Check the category-wise cut-off for your zone.', 'Keep watching your RRB website for the PET schedule and admit card.'),
        applyLink: 'https://www.indianrailways.gov.in', officialSite: 'https://www.indianrailways.gov.in'
      }),

      mk('SBI Clerk Prelims Result 2026 (CRPD/CR/2026-27/17) – 7,680 Regular Vacancies', 'State Bank of India', 'result', {
        posted: '2026-11-18', stage: 'Prelims Result', resultDate: '2026-11-18',
        description: 'SBI has released the Clerk Prelims result PDF and scorecard link. Qualified candidates appear for the Mains exam, which was scheduled for 26 and 27 November 2026.',
        dates: [D('Prelims exam (start)', '2026-09-26'), D('Mains exam (start)', '2026-11-26')],
        howto: L('Open sbi.bank.in and go to Careers.', 'Open the result link for advertisement CRPD/CR/2026-27/17.', 'Download the result PDF and search for your roll number.', 'Download your scorecard with your login details.'),
        applyLink: 'https://sbi.bank.in', officialSite: 'https://sbi.bank.in'
      }),

      mk('UPSSSC Excise Constable Result 2026 (Adv. 08-Exam/2026) – Cut-off Out', 'Uttar Pradesh Subordinate Service Selection Commission (UPSSSC)', 'result', {
        posted: '2026-11-23', state: 'Uttar Pradesh', stage: 'Written Exam Result & Cut-off', resultDate: '2026-11-23',
        description: L('UPSSSC has declared the Excise Constable Main Examination result for 820 posts (722 notified plus 98 added by corrigendum).', 'Category-wise cut-off: UR 82.50, OBC 79.25, EWS 80.00, SC 69.75, ST 64.50.', 'Shortlisted candidates go to the Physical Measurement Test (PMT) and Physical Efficiency Test (PET). Check the UPSSSC website for the exact PMT / PET dates.'),
        dates: [D('Main exam', '2026-09-20')],
        howto: L('Open the UPSSSC website and go to the Result section.', 'Open the Excise Constable result link.', 'Search for your roll number in the PDF.', 'Check the cut-off for your category.'),
        applyLink: 'https://upsssc.gov.in', officialSite: 'https://upsssc.gov.in'
      })
    ];
  }

  /* Public visitors read jobs.json (same data for everyone).
     The admin page keeps a working copy in localStorage and publishes it to jobs.json. */
  const IS_ADMIN = /(^|\/)admin(\.html)?\/?$/i.test(location.pathname);
  let CACHE = null;

  function loadAll() {
    if (!IS_ADMIN && CACHE) return CACHE;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* fall through to seed */ }
    // first run of this version: load the real listings and keep anything the admin created earlier (old demo entries are dropped)
    let keep = [];
    try { keep = JSON.parse(localStorage.getItem(OLD_KEY) || '[]').filter(j => j && !DEMO_TITLES.has(j.title)); } catch (e) {}
    const s = seed().concat(keep); saveAll(s); return s;
  }
  function saveAll(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); changed(); } catch (e) { alert('Storage is full or blocked in this browser.'); } }

  /* ---------- derived state ---------- */
  const total = j => (j.posts || []).reduce((s, p) => s + (Number(p.vacancies) || 0), 0);
  const quals = j => [...new Set((j.posts || []).map(p => p.qualification).filter(Boolean))];
  const isExpired = j => !!j.archived || (!!j.lastDate && j.lastDate < today());
  const daysLeft = j => j.lastDate ? daysBetween(today(), j.lastDate) : null;
  const NEW_DAYS = 5; // "NEW" badge: only for LIVE posts added within the last 5 days (change here)
  const isNew = j => !isExpired(j) && Date.now() - (j.createdAt || 0) < NEW_DAYS * 86400000;
  const isUpdated = j => !isExpired(j) && !isNew(j) && Date.now() - (j.updatedAt || 0) < 2 * 86400000 && (j.updatedAt - j.createdAt) > 3600000;
  const byId = id => loadAll().find(j => j.id === id);
  const published = () => loadAll().filter(j => j.status !== 'draft');
  const live = () => published().filter(j => !isExpired(j));
  const old = () => published().filter(isExpired);
  const sortLatest = (a, b) => (b.featured - a.featured) || (b.updatedAt - a.updatedAt);

  function search(list, o = {}) {
    const q = (o.q || '').toLowerCase().trim();
    let r = list.filter(j => {
      if (o.cat && j.category !== o.cat) return false;
      if (o.qual && !quals(j).includes(o.qual)) return false;
      if (o.state && j.state !== o.state) return false;
      if (q) {
        const hay = [j.title, j.org, j.state, j.description, ...(j.posts || []).flatMap(p => [p.name, p.qualification])].join(' ').toLowerCase();
        if (!q.split(/\s+/).every(w => hay.includes(w))) return false;
      }
      return true;
    });
    const sorts = {
      latest: sortLatest,
      lastdate: (a, b) => (a.lastDate || '9999') .localeCompare(b.lastDate || '9999'),
      vacancies: (a, b) => total(b) - total(a),
      recentold: (a, b) => (b.lastDate || '').localeCompare(a.lastDate || '')
    };
    return r.sort(sorts[o.sort] || sortLatest);
  }

  /* ---------- UI fragments ---------- */
  function statusBadge(j) {
    if (j.archived) return '<span class="badge grey">Archived</span>';
    const dl = daysLeft(j);
    if (dl === null) return (j.category === 'result' || j.category === 'syllabus') ? '' : '<span class="badge ok">Open</span>';
    if (dl < 0) return `<span class="badge bad">Expired ${Math.abs(dl)}d ago</span>`;
    if (dl === 0) return '<span class="badge bad">Last day today</span>';
    if (dl <= 5) return `<span class="badge warn">${dl} day${dl > 1 ? 's' : ''} left</span>`;
    return `<span class="badge ok">${dl} days left</span>`;
  }
  const flag = j => isNew(j) ? '<span class="badge new">NEW</span>' : isUpdated(j) ? '<span class="badge warn">UPDATED</span>' : '';

  function card(j) {
    const c = cat(j.category), t = total(j), q = quals(j);
    return `<article class="card ${isExpired(j) ? 'old-item' : ''}" style="--c:${c.color}">
      <div class="card-top"><span class="chip">${c.icon} ${esc(c.label)}</span>${flag(j)} ${statusBadge(j)}</div>
      <h3><a href="post.html?id=${j.id}">${esc(j.title)}</a></h3>
      <p class="org">${esc(j.org)} · ${esc(j.state)}</p>
      <div class="meta">
        ${t ? `<span>👥 ${t.toLocaleString('en-IN')} posts</span>` : ''}
        ${q.slice(0, 3).map(x => `<span>🎓 ${esc(x)}</span>`).join('')}
        ${q.length > 3 ? `<span>+${q.length - 3} more</span>` : ''}
        ${j.lastDate ? `<span>📅 ${fmt(j.lastDate)}</span>` : ''}
      </div>
      <a class="btn sm" href="post.html?id=${j.id}">View Details →</a>
    </article>`;
  }

  function layout(active) {
    const links = [['index.html', 'Home', 'home'], ...CATS.map(c => [`jobs.html?cat=${c.id}`, c.label, c.id]), ['old-jobs.html', 'Old Jobs', 'old']];
    document.getElementById('site-header').outerHTML = `
    <header class="site-header"><div class="container nav-row">
      <a class="logo" href="index.html"><span class="logo-mark">CG</span><span>${SITE.name} <b>${SITE.ver}</b></span></a>
      <nav class="nav" id="nav">${links.map(l => `<a href="${l[0]}" class="${l[2] === active ? 'active' : ''}">${l[1]}</a>`).join('')}</nav>
      <form class="hsearch" id="hsearch" role="search">
        <input name="q" type="search" placeholder="Search jobs…" aria-label="Search jobs" autocomplete="off">
        <button type="submit" aria-label="Search"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></button>
      </form>
      <button class="icon-btn" id="theme-btn" title="Toggle dark mode">🌓</button>
      <button class="icon-btn menu-toggle" id="menu-btn" aria-label="Menu">☰</button>
    </div></header>`;
    document.getElementById('site-footer').outerHTML = `
    <footer class="site-footer"><div class="container footer-row">
      <div><b>${SITE.name} ${SITE.ver}</b> – ${SITE.tagline}<br>Always verify details on the official website before applying.</div>
      <div><a href="index.html">Home</a><a href="old-jobs.html">Old Jobs</a><a href="admin.html">Admin</a></div>
    </div></footer>`;
    const hs = document.getElementById('hsearch');
    hs.q.value = new URLSearchParams(location.search).get('q') || '';
    hs.onsubmit = e => { e.preventDefault(); location.href = 'jobs.html?q=' + encodeURIComponent(hs.q.value.trim()); };
    document.getElementById('menu-btn').onclick = () => document.getElementById('nav').classList.toggle('open');
    document.getElementById('theme-btn').onclick = () => {
      const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = t; try { localStorage.setItem('jp_theme', t); } catch (e) {}
    };
  }
  try { const t = localStorage.getItem('jp_theme'); if (t) document.documentElement.dataset.theme = t; } catch (e) {}

  /* ---------- page controllers ---------- */
  const qs = new URLSearchParams(location.search);

  function initHome() {
    layout('home');
    const l = live(), o = old();
    const openJobs = l.filter(j => j.category === 'job');
    document.getElementById('stats').innerHTML = [
      [openJobs.length, 'Open Vacancies'],
      [openJobs.reduce((s, j) => s + total(j), 0).toLocaleString('en-IN'), 'Total Posts'],
      [l.filter(j => j.category === 'result' || j.category === 'admit').length, 'Results & Admit Cards'],
      [o.length, 'In Old Jobs']
    ].map(s => `<div class="stat"><b>${s[0]}</b><span>${s[1]}</span></div>`).join('');

    document.getElementById('quick').innerHTML = QUICK_QUALS.map(q => `<a href="jobs.html?qual=${encodeURIComponent(q)}">${esc(q)}</a>`).join('');

    const soon = l.filter(j => j.category === 'job' && daysLeft(j) !== null && daysLeft(j) <= 7).sort((a, b) => a.lastDate.localeCompare(b.lastDate));
    const soonEl = document.getElementById('closing');
    soonEl.innerHTML = soon.length ? soon.map(card).join('') : '<div class="empty">No vacancies closing in the next 7 days.</div>';

    document.getElementById('boxes').innerHTML = CATS.map(c => {
      const items = l.filter(j => j.category === c.id).sort(sortLatest).slice(0, 8);
      return `<section class="box" style="--c:${c.color}">
        <div class="box-head"><span>${c.icon} ${c.label}</span><a href="jobs.html?cat=${c.id}">View all</a></div>
        <ul>${items.length ? items.map(j => `<li><a href="post.html?id=${j.id}"><span>${esc(j.title)}<small>${esc(j.org)}${j.lastDate ? ' · Last date ' + fmt(j.lastDate) : ''}</small></span>${flag(j)}</a></li>`).join('') : '<li class="empty">Nothing here yet.</li>'}</ul>
      </section>`;
    }).join('');
  }

  function fillFilters(withCat) {
    const states = [...new Set(loadAll().map(j => j.state).filter(Boolean))].sort();
    if (withCat) document.getElementById('f-cat').innerHTML = '<option value="">All Categories</option>' + CATS.map(c => `<option value="${c.id}">${c.label}</option>`).join('');
    document.getElementById('f-qual').innerHTML = '<option value="">All Qualifications</option>' + QUALS.map(q => `<option>${esc(q)}</option>`).join('');
    document.getElementById('f-state').innerHTML = '<option value="">All States</option>' + states.map(s => `<option>${esc(s)}</option>`).join('');
  }

  function initList(isOld) {
    layout(isOld ? 'old' : (qs.get('cat') || 'jobs'));
    fillFilters(true);
    const f = { q: document.getElementById('f-q'), cat: document.getElementById('f-cat'), qual: document.getElementById('f-qual'), state: document.getElementById('f-state'), sort: document.getElementById('f-sort') };
    f.q.value = qs.get('q') || ''; f.cat.value = qs.get('cat') || ''; f.qual.value = qs.get('qual') || '';
    if ([...f.sort.options].some(o => o.value === qs.get('sort'))) f.sort.value = qs.get('sort');
    const cc = qs.get('cat');
    if (cc && !isOld) { document.getElementById('list-title').textContent = cat(cc).label; }
    const render = () => {
      const res = search(isOld ? old() : live(), { q: f.q.value, cat: f.cat.value, qual: f.qual.value, state: f.state.value, sort: f.sort.value });
      document.getElementById('count').textContent = `${res.length} result${res.length === 1 ? '' : 's'}`;
      document.getElementById('results').innerHTML = res.length ? res.map(card).join('') : '<div class="empty" style="grid-column:1/-1">No matching entries found.</div>';
    };
    Object.values(f).forEach(el => el.addEventListener('input', render)); // 'input' only, so a click right after typing is not lost
    render();
  }

  function initPost() {
    layout('');
    const j = byId(qs.get('id')) || (qs.get('s') ? loadAll().find(x => x.slug === qs.get('s')) : null);
    const root = document.getElementById('post');
    if (!j || j.status === 'draft') { root.innerHTML = '<div class="panel empty">This post was not found. <a href="index.html" style="color:var(--primary);font-weight:700">Go home</a></div>'; return; }
    track(j.id);
    document.title = (j.seoTitle || (j.title + ' – ' + SITE.name + ' ' + SITE.ver));
    if (j.metaDesc || j.description) {
      let m = document.querySelector('meta[name=description]');
      if (!m) { m = document.createElement('meta'); m.name = 'description'; document.head.appendChild(m); }
      m.content = j.metaDesc || String(j.description).slice(0, 160);
    }
    const T = TYPES[j.category] || TYPES.job;
    const c = cat(j.category), t = total(j), exp = isExpired(j), dl = daysLeft(j);
    const posts = j.posts || [];
    const lines = txt => String(txt || '').split('\n').map(x => x.trim()).filter(Boolean);

    /* ----- hero ----- */
    const kv = [['Location', j.state]];
    if (t) kv.push(['Total Posts', t.toLocaleString('en-IN')]);
    if (j.stage) kv.push(['Result Stage', j.stage]);
    if (j.keyType) kv.push(['Answer Key', j.keyType]);
    if (j.examName) kv.push(['Exam', j.examName]);
    if (j.courseLevel) kv.push(['Course Level', j.courseLevel]);
    if (j.session) kv.push(['Session', j.session]);
    if (j.lastDate) kv.push([T.kvLast, fmt(j.lastDate)]);
    if (j.salary) kv.push(['Salary', j.salary]);
    const fr = feeRows(j);
    if (j.fee && !fr.length) kv.push(['Fee', j.fee]);
    const cd = (dl === null) ? '' : exp ? `<span class="badge grey">Closed</span>` : `<span class="cd-inline"><b>${dl}</b> day${dl === 1 ? '' : 's'} left</span>`;

    /* ----- important dates + application fee (side by side) ----- */
    const dates = [];
    if (j.startDate) dates.push(['Application Start', j.startDate]);
    if (j.admitDate) dates.push(['Admit Card Release', j.admitDate]);
    if (j.resultDate) dates.push(['Result Declared', j.resultDate]);
    if (j.objStart) dates.push(['Objection Window Starts', j.objStart]);
    if (j.lastDate) dates.push([T.kvLast, j.lastDate, true]);
    if (j.examDate) dates.push(['Exam Date', j.examDate]);
    (j.dates || []).forEach(d => dates.push([d.label, d.date]));
    const datesPanel = dates.length ? `<div class="panel"><h2>📅 Important Dates</h2><ul class="dates">${dates.map(d => `<li class="${d[2] ? 'is-last' : ''}"><span>${esc(d[0])}</span><b>${fmt(d[1])}</b></li>`).join('')}</ul></div>` : '';
    let feePanel = '';
    if (fr.length) {
      feePanel = `<div class="panel"><h2>💰 Application Fee</h2><ul class="dates">${fr.map(r => `<li><span>${esc(r[0])}</span><b>${esc(r[1])}</b></li>`).join('')}</ul>
        ${j.fees.mode ? `<p class="hint" style="margin-top:10px">💳 Payment mode: ${esc(j.fees.mode)}</p>` : ''}${j.fees.note ? `<p class="hint">${esc(j.fees.note)}</p>` : ''}</div>`;
    } else if (j.fee) {
      feePanel = `<div class="panel"><h2>💰 Application Fee</h2><p>${esc(j.fee)}</p></div>`;
    }
    const topRow = (datesPanel || feePanel) ? `<div class="two-col ${datesPanel && feePanel ? '' : 'single'}">${datesPanel}${feePanel}</div>` : '';

    /* ----- age limit (own section) ----- */
    const ageGroups = new Map();
    posts.forEach(p => { const a = ageText(p); if (a) ageGroups.set(a, [...(ageGroups.get(a) || []), p.name]); });
    const ageMeta = [j.ageAsOn ? `Age is calculated as on <b>${fmt(j.ageAsOn)}</b>.` : '', j.ageNote ? esc(j.ageNote) : ''].filter(Boolean).join(' ');
    let agePanel = '';
    if (ageGroups.size || ageMeta) {
      let body = '';
      if (ageGroups.size === 1 && posts.length > 1) body = `<p style="font-size:1.1rem"><b>${esc([...ageGroups.keys()][0])}</b> <span class="muted">(all posts)</span></p>`;
      else if (ageGroups.size) body = `<div class="table-wrap"><table class="t"><thead><tr><th>Age limit</th><th>Applicable posts</th></tr></thead><tbody>${[...ageGroups].map(([a, ns]) => `<tr><td><b>${esc(a)}</b></td><td>${esc(ns.join(', '))}</td></tr>`).join('')}</tbody></table></div>`;
      agePanel = `<div class="panel"><h2>🎂 Age Limit</h2>${body}${ageMeta ? `<p class="hint" style="margin-top:10px">${ageMeta}</p>` : ''}</div>`;
    }

    /* ----- posts & vacancies (columns with no data are hidden) ----- */
    const cols = [
      [T.rowName || 'Post name', p => p.name ? `<b>${esc(p.name)}</b>` : '', posts.some(p => p.name)],
      ['Vacancies', p => p.vacancies ? Number(p.vacancies).toLocaleString('en-IN') : '', posts.some(p => p.vacancies)],
      ['Qualification', p => (p.qualification ? `<b>${esc(p.qualification)}</b>` : '') + fmtLines(p.qualDetail, p.qualStyle), posts.some(p => p.qualification || p.qualDetail)],
      ['Pay', p => esc(p.pay || ''), posts.some(p => p.pay)]
    ].filter(x => x[2]);
    const rows = posts.map(p => `<tr>${cols.map(x => `<td>${x[1](p)}</td>`).join('')}</tr>`).join('');
    const vk = VAC_KEYS.filter(k => posts.some(p => p.vac && Number(p.vac[k[0]])));
    const splitRows = posts.filter(p => p.vac && vk.some(k => Number(p.vac[k[0]]))).map(p =>
      `<tr><td><b>${esc(p.name)}</b></td>${vk.map(k => `<td>${p.vac[k[0]] || ''}</td>`).join('')}<td><b>${Number(p.vacancies || 0).toLocaleString('en-IN')}</b></td></tr>`).join('');
    const postsPanel = rows ? `<div class="panel"><h2>📋 ${esc(T.postsTitle || 'Posts & Vacancies')}${t ? ` <span class="muted" style="font-weight:600;font-size:.9rem">– ${t.toLocaleString('en-IN')} total</span>` : ''}</h2><div class="table-wrap"><table class="t"><thead><tr>${cols.map(x => `<th>${esc(x[0])}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></div>` : '';
    const splitPanel = vk.length ? `<div class="panel"><h2>Category-wise Vacancies</h2><div class="table-wrap"><table class="t"><thead><tr><th>${esc(T.rowName || 'Post')}</th>${vk.map(k => `<th>${k[1]}</th>`).join('')}<th>Total</th></tr></thead><tbody>${splitRows}</tbody></table></div></div>` : '';

    /* ----- mode of selection, pattern, how to ----- */
    const selPanel = lines(j.selection).length ? `<div class="panel"><h2>✅ Mode of Selection</h2><ol class="steps">${lines(j.selection).map(s => `<li>${esc(s)}</li>`).join('')}</ol></div>` : '';
    const patPanel = j.pattern ? `<div class="panel"><h2>Exam Pattern &amp; Syllabus</h2><ul class="steps">${lines(j.pattern).map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>` : '';
    const howPanel = j.howto ? `<div class="panel"><h2>${esc(T.howTitle)}</h2><ol class="steps">${lines(j.howto).map(s => `<li>${esc(s)}</li>`).join('')}</ol></div>` : '';
    const overview = j.description ? `<div class="panel"><h2>Overview</h2><p class="rich">${esc(j.description)}</p></div>` : '';

    /* ----- apply / notification links (bottom) ----- */
    const links = [[T.applyLabel, j.applyLink, true], ['Exam City Slip', j.slipLink], ['Cut-off / Merit List', j.cutoffLink],
      [j.notifLinkHi ? 'Official Notification (English)' : 'Official Notification', j.notifLink], ['Official Notification (Hindi)', j.notifLinkHi], ['Official Website', j.officialSite]].filter(l => safeUrl(l[1]));
    const linksPanel = links.length ? `<div class="panel"><h2>🔗 Important Links</h2><div class="link-grid">${links.map(l => `<a class="btn ${l[2] ? '' : 'ghost'}" href="${esc(safeUrl(l[1]))}" target="_blank" rel="noopener noreferrer">${esc(l[0])} ↗</a>`).join('')}</div></div>` : '';

    /* ----- related updates ----- */
    const parent = j.parentId ? byId(j.parentId) : null, pOk = parent && parent.status !== 'draft';
    const rel = [];
    if (pOk) rel.push(['📄 Original: ' + parent.title, parent.id]);
    published().filter(x => x.parentId && x.id !== j.id && (x.parentId === j.id || (pOk && x.parentId === parent.id))).sort(sortLatest)
      .forEach(x => rel.push([cat(x.category).icon + ' ' + cat(x.category).label + ' – ' + x.title, x.id]));
    const relPanel = rel.length ? `<div class="panel links"><h2>Related Updates</h2>${rel.map(r => `<a href="post.html?id=${r[1]}"><span>${esc(r[0])}</span> <span>→</span></a>`).join('')}</div>` : '';
    const sharePanel = `<div class="panel share-row"><h2 style="margin:0">Share</h2><a class="btn good" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(j.title + ' – ' + location.href)}">Share on WhatsApp</a></div>`;

    root.innerHTML = `
      ${exp ? '<div class="notice" style="margin-top:20px">⚠️ This notification has expired / been archived. Details are kept for reference.</div>' : ''}
      <div class="post-wrap">
        <div class="panel detail-hero" style="--c:${c.color}">
          <span class="chip">${c.icon} ${esc(c.label)}</span> ${flag(j)} ${statusBadge(j)}
          <h1>${esc(j.title)}</h1><p class="org">${esc(j.org)}</p>
          <div class="kv">${kv.map(x => `<div><small>${esc(x[0])}</small><b>${esc(x[1])}</b></div>`).join('')}</div>
        </div>
        ${overview}
        ${topRow}
        ${agePanel}
        ${postsPanel}
        ${splitPanel}
        ${selPanel}
        ${patPanel}
        ${howPanel}
        ${linksPanel}
        ${relPanel}
        ${sharePanel}
      </div>`;
  }

  /* ---------- site settings: categories + counter URL (published as site.json) ---------- */
  const CAT_KEY = 'jp_cats_v1', CFG_KEY = 'jp_site_cfg_v1', PUB_KEY = 'jp_pub_snap';
  const DEFAULT_CATS = CATS.map(c => ({ ...c }));
  function changed() { try { window.dispatchEvent(new Event('jp-changed')); } catch (e) {} }
  function setCats(arr) { // replaces CATS in place so every module keeps the same array reference
    const list = (Array.isArray(arr) ? arr : []).filter(c => c && c.id && c.label)
      .map(c => ({ id: String(c.id), label: String(c.label), icon: c.icon || '📄', color: c.color || '#0f766e' }));
    if (!list.some(c => c.id === 'job')) list.unshift({ ...DEFAULT_CATS[0] }); // "Latest Jobs" is required by the home page
    CATS.length = 0; list.forEach(c => CATS.push(c));
  }
  function saveCats(arr) { setCats(arr); try { localStorage.setItem(CAT_KEY, JSON.stringify(CATS)); } catch (e) {} changed(); }
  const normDb = u => { u = String(u || '').trim().replace(/\/+$/, ''); return /^https:\/\/[^\s/]+(\/[^\s]*)?$/.test(u) ? u : ''; };
  let STATS_DB = '';
  const getCfg = () => { try { return JSON.parse(localStorage.getItem(CFG_KEY)) || {}; } catch (e) { return {}; } };
  function saveCfg(c) { try { localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch (e) {} STATS_DB = normDb(c.statsDb); changed(); }
  const siteJson = () => ({ categories: CATS.map(c => ({ id: c.id, label: c.label, icon: c.icon, color: c.color })), statsDb: STATS_DB });

  // "unpublished changes" indicator: compare a hash of the working copy with the hash at the last publish
  const djb = str => { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return String(h); };
  const snapshot = () => djb(JSON.stringify(loadAll()) + '|' + JSON.stringify(siteJson()));
  const markPublished = () => { try { localStorage.setItem(PUB_KEY, snapshot()); } catch (e) {} };
  const isDirty = () => localStorage.getItem(PUB_KEY) !== snapshot();

  /* ---------- visitor statistics (optional, Firebase Realtime Database over plain REST) ---------- */
  const INC = n => ({ '.sv': { increment: n || 1 } });
  const fbKey = k => String(k).replace(/[.#$\/\[\]]/g, '_');
  const dayKey = (back = 0) => new Date(Date.now() + 19800000 - back * 86400000).toISOString().slice(0, 10).replace(/-/g, ''); // IST day
  const fb = (path, method, body) => fetch(`${STATS_DB}/${path}.json`, { method: method || 'GET', body: body ? JSON.stringify(body) : undefined, keepalive: !!body })
    .then(r => r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)));
  // one atomic multi-path write; falls back to single writes if the multi-path form is rejected
  const writeMany = (base, up) => fb(base, 'PATCH', up).catch(() => Promise.all(Object.keys(up).map(p => fb(base + '/' + p, 'PUT', up[p]).catch(() => {}))));

  function track(jobId) {
    if (IS_ADMIN || !STATS_DB) return;
    const d = dayKey(), up = { 'site/total': INC(), ['site/day/' + d]: INC() };
    if (jobId) {
      let seen = null; const sk = 'jp_v_' + jobId;
      try { seen = sessionStorage.getItem(sk); sessionStorage.setItem(sk, '1'); } catch (e) {}
      if (!seen) { const k = fbKey(jobId); up['jobs/' + k + '/total'] = INC(); up['jobs/' + k + '/day/' + d] = INC(); } // one view per visitor session
    }
    writeMany('stats', up).catch(() => {});
  }

  // live visitors: every open tab pings once per minute-bucket; live = busiest of the last two buckets
  const bucket = (back = 0) => 'b' + (Math.floor(Date.now() / 60000) - back);
  let lastBucket = '';
  function ping() {
    if (IS_ADMIN || !STATS_DB || document.visibilityState === 'hidden') return Promise.resolve();
    const b = bucket(); if (b === lastBucket) return Promise.resolve(); lastBucket = b;
    const up = { [b]: INC() }; for (let i = 3; i <= 5; i++) up[bucket(i)] = null; // also clears old buckets
    return fb('stats/live', 'PATCH', up).catch(() => {});
  }
  async function liveCount() {
    if (!STATS_DB) return null;
    try { const d = (await fb('stats/live')) || {}; return Math.max(d[bucket()] || 0, d[bucket(1)] || 0); } catch (e) { return null; }
  }
  let STATS_CACHE = null, STATS_AT = 0;
  async function readStats(force) {
    if (!STATS_DB) return null;
    if (!force && STATS_CACHE && Date.now() - STATS_AT < 30000) return STATS_CACHE;
    STATS_CACHE = (await fb('stats')) || {}; STATS_AT = Date.now(); return STATS_CACHE;
  }
  function startLive() {
    if (IS_ADMIN || !STATS_DB) return;
    const pill = document.createElement('div'); pill.className = 'live-pill'; pill.hidden = true; document.body.appendChild(pill);
    const tick = async () => {
      await ping(); const n = await liveCount();
      if (n !== null) { pill.hidden = false; pill.innerHTML = `<i></i>${Math.max(n, 1)} online now`; }
    };
    tick(); setInterval(tick, 50000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(); });
  }

  /* ---------- boot ---------- */
  const noCache = f => fetch(f + '?v=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
  const fetchJobs = () => noCache('jobs.json').then(d => Array.isArray(d) ? d : null);
  const fetchSite = () => noCache('site.json').then(d => d && typeof d === 'object' && !Array.isArray(d) ? d : null);

  let ready;
  if (IS_ADMIN) {
    // admin keeps a working copy in localStorage; on a new browser/PC it starts from the live files
    const freshJobs = !localStorage.getItem(KEY);
    ready = (async () => {
      let got = false;
      if (freshJobs) { const d = await fetchJobs(); if (d) { saveAll(d); got = true; } }
      const hasCats = localStorage.getItem(CAT_KEY), hasCfg = localStorage.getItem(CFG_KEY);
      if (hasCats) { try { setCats(JSON.parse(hasCats)); } catch (e) {} }
      if (!hasCats || !hasCfg) {
        const site = await fetchSite();
        if (site) {
          if (!hasCats && site.categories) { setCats(site.categories); try { localStorage.setItem(CAT_KEY, JSON.stringify(CATS)); } catch (e) {} }
          if (!hasCfg) { try { localStorage.setItem(CFG_KEY, JSON.stringify({ statsDb: site.statsDb || '' })); } catch (e) {} }
        }
      }
      STATS_DB = normDb(getCfg().statsDb);
      if (got && !localStorage.getItem(PUB_KEY)) markPublished(); // everything came from the live site, so nothing is unpublished
    })();
  } else {
    // visitors: always the published files, never their own localStorage
    ready = Promise.all([
      fetchJobs().then(d => { CACHE = d; }),
      fetchSite().then(site => { if (site) { if (site.categories) setCats(site.categories); STATS_DB = normDb(site.statsDb); } })
    ]);
  }

  document.addEventListener('DOMContentLoaded', async () => {
    await ready;
    const p = document.body.dataset.page;
    if (p === 'home') initHome();
    else if (p === 'list') initList(false);
    else if (p === 'old') initList(true);
    else if (p === 'post') initPost();
    if (p !== 'post') track();
    startLive();
  });

  return { ready, IS_ADMIN, DEFAULT_CATS, saveCats, getCfg, saveCfg, normDb, siteJson, markPublished, isDirty, readStats, liveCount, fbKey, dayKey, statsEnabled: () => !!STATS_DB, KEY, CATS, QUALS, TYPES, FEE_KEYS, VAC_KEYS, feeSummary, fmtFee, ageText, loadAll, saveAll, seed, uid, esc, fmt, today, addDays, total, quals, isExpired, daysLeft, statusBadge, cat, safeUrl };
})();
