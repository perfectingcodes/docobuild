/* DOCO Trainers: the three labelled sample pages, the working draft kept in this browser, and shared helpers.
   The server (/api/trainers) holds the real pages; the studio keeps this copy so the live preview can follow along.
   Every trainer sells one thing: a monthly membership to their program. */
(function () {
  'use strict';
  var KEY = 'doco_trainer_mock', UNLOCK = 'doco_trainer_unlocked', DONE = 'doco_trainer_done';
  var PRODUCTS = {
    sport: { name: 'Sports Energy', flavor: 'Strawberry + mint', fact: '80 mg caffeine + L-theanine', price: 34.95, color: '#d63a30', img: 'assets/bf-box-energy.webp', box: 'assets/pouch-sport.webp' },
    multi: { name: 'Multivitamin', flavor: 'Cranberry', fact: 'Ten nutrients in one strip', price: 34.95, color: '#ef8120', img: 'assets/bf-box-multivitamin.webp', box: 'assets/pouch-multi.webp' },
    calm: { name: 'Calm + Stress', flavor: 'Lemon', fact: '50 mg L-theanine + 5 botanicals', price: 34.95, color: '#1f82b8', img: 'assets/bf-box-calm.webp', box: 'assets/pouch-calm.webp' },
    sleep: { name: 'Sleep', flavor: 'Cranberry', fact: 'Tart cherry, saffron and B6', price: 34.95, color: '#6a4fc4', img: 'assets/bf-box-sleep.webp', box: 'assets/pouch-sleep.webp' }
  };
  var THEMES = {
    black: { name: 'Black', bg: '#0b0b0b', fg: '#ffffff' },
    white: { name: 'White', bg: '#ffffff', fg: '#111111' },
    gray: { name: 'Gray', bg: '#e9e9e7', fg: '#111111' },
    orange: { name: 'DOCO orange', bg: '#f7941d', fg: '#111111' }
  };
  var SPECIALTIES = ['Strength', 'Fat loss', 'Mobility', 'Running', 'HIIT', 'Beginners', 'Over 50', 'Pre and postnatal', 'Yoga', 'Sport performance'];
  var SAMPLES = {
    maya: {
      sample: true, slug: 'maya', name: 'Maya Reyes', headline: 'Strong in three sessions a week.', city: 'Miami, FL', theme: 'black', photo: 'assets/hero-lifestyle.webp',
      bio: 'I coach busy people who want to lift without living in the gym. Every plan I write fits in three sessions, uses equipment most gyms have, and tells you exactly what to do when you walk in.',
      specialties: ['Strength', 'Beginners', 'HIIT'], instagram: '@maya.sample', code: 'MAYA15',
      layout: 'bold', consult: true, sections: ['program', 'inperson', 'consult', 'about'],
      inperson: { on: true, area: 'Brickell and Miami Beach. At my gym, your building gym, or outdoors.', single: 85, monthly: 280, length: 60 },
      course: { title: 'Three Day Strong', blurb: 'Three full body strength sessions a week, written for you every month. You get the lifts, the sets, and a short video for every movement.', level: 'Beginner', weeks: 6, price: 19, trial: 7,
        includes: ['A new month of sessions on the 1st', 'Video demo for every lift', 'Printable session sheets', 'Monthly check-in with Maya'],
        modules: [
          { title: 'Start here', lessons: [{ t: 'How the plan works', m: 4 }, { t: 'What to bring to the gym', m: 3 }, { t: 'Finding your starting weights', m: 7 }] },
          { title: 'Weeks 1 and 2: Learn the lifts', lessons: [{ t: 'Session A: Squat and press', m: 18 }, { t: 'Session B: Hinge and row', m: 17 }, { t: 'Session C: Carry and core', m: 14 }] },
          { title: 'Weeks 3 to 6: Add weight', lessons: [{ t: 'When to go heavier', m: 6 }, { t: 'Session A, level two', m: 20 }, { t: 'Session B, level two', m: 19 }, { t: 'Your week six check-in', m: 8 }] }
        ] },
      picks: { sport: 'In my gym bag for early sessions.', multi: 'My first strip of the day, right after water.' }
    },
    jordan: {
      sample: true, slug: 'jordan', name: 'Jordan Cole', headline: 'Move better. Then move more.', city: 'Austin, TX', theme: 'gray', photo: 'assets/home/art-multi-portrait.webp',
      bio: 'I work with desk workers and weekend athletes on mobility that carries over to real training. Short sessions, no equipment, and a plan you can do on the living room floor.',
      specialties: ['Mobility', 'Yoga', 'Running'], instagram: '@jordan.sample', code: 'JORDAN15',
      layout: 'split', consult: true, sections: ['program', 'about', 'inperson', 'consult'],
      inperson: { on: true, area: 'Central Austin. In your home or at Zilker Park.', single: 70, monthly: 240, length: 45 },
      course: { title: 'The Fifteen Minute Reset', blurb: 'Daily mobility sessions, fifteen minutes each, with a new block every month. Follow along on your phone, no equipment needed.', level: 'All levels', weeks: 4, price: 12, trial: 14,
        includes: ['New follow-along sessions monthly', 'A desk break routine', 'Weekly calendar'],
        modules: [
          { title: 'Week 1: Hips', lessons: [{ t: 'Morning hip flow', m: 15 }, { t: 'Desk break routine', m: 5 }, { t: 'Evening hip flow', m: 15 }] },
          { title: 'Week 2: Shoulders', lessons: [{ t: 'Open up the chest', m: 15 }, { t: 'Overhead reach', m: 14 }] },
          { title: 'Weeks 3 and 4: Full body', lessons: [{ t: 'The long flow', m: 18 }, { t: 'Build your own fifteen', m: 9 }] }
        ] },
      picks: { calm: 'Lives in my desk drawer.', sleep: 'Part of how I wind down at night.' }
    },
    ray: {
      sample: true, slug: 'ray', name: 'Ray Alvarez', headline: 'Fit at fifty, and then some.', city: 'San Diego, CA', theme: 'white', photo: 'assets/lifestyle-desk.webp',
      bio: 'I started coaching at fifty two. My clients are over forty five, want to stay strong, and would rather train smart than train sore.',
      specialties: ['Over 50', 'Strength', 'Mobility'], instagram: '@ray.sample', code: 'RAY15',
      layout: 'minimal', consult: false, sections: ['about', 'program'],
      inperson: { on: false, area: '', single: 75, monthly: 260, length: 60 },
      course: { title: 'Strong After Fifty', blurb: 'Short strength sessions with options for every level, plus balance work. A fresh plan every month, built for over forty five.', level: 'Beginner', weeks: 2, price: 9, trial: 0,
        includes: ['Four guided sessions a month', 'Easier and harder options', 'Balance work'],
        modules: [
          { title: 'Week 1', lessons: [{ t: 'Welcome and setup', m: 5 }, { t: 'Session one: Sit, stand, push', m: 16 }, { t: 'Session two: Pull and carry', m: 16 }] },
          { title: 'Week 2', lessons: [{ t: 'Session three: Add a set', m: 18 }, { t: 'Session four: Put it together', m: 20 }] }
        ] },
      picks: { sport: 'Goes in my shirt pocket on training days.', multi: 'One strip, no pills to count out.' }
    }
  };
  var BLANK = {
    slug: 'me', name: '', headline: '', city: '', theme: 'black', photo: '', bio: '', specialties: [], instagram: '', code: '', published: false,
    layout: 'bold', consult: true, sections: ['program', 'consult', 'about'],
    inperson: { on: false, area: '', single: 75, monthly: 260, length: 60 },
    course: { title: '', blurb: '', level: 'Beginner', weeks: 4, price: 15, trial: 7, includes: ['A new month of sessions', 'Video for every session'],
      modules: [{ title: 'Start here', lessons: [{ t: 'Welcome', m: 3 }, { t: 'How to use this course', m: 5 }] }, { title: 'Week 1', lessons: [{ t: 'Session one', m: 20 }, { t: 'Session two', m: 20 }] }] },
    picks: { sport: '' }
  };
  var LAYOUTS = {
    bold: { name: 'Bold', note: 'Big photo, huge name. Made for Instagram traffic.' },
    split: { name: 'Split', note: 'Photo beside your story. Calm and clean.' },
    minimal: { name: 'Minimal', note: 'Text first, small photo. Lets your program lead.' }
  };
  var SECTIONS = { program: 'Membership', inperson: 'In-person training', consult: 'Free intro call', about: 'About me' };
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  // Older drafts sold one-time or free access. Everything is monthly now.
  function upgrade(d) {
    if (!d || !d.course) return d;
    var c = d.course;
    if (c.access || !(Number(c.price) >= 1)) { if (!(Number(c.price) >= 1) || Number(c.price) > 99) c.price = 15; delete c.access; }
    if (c.trial == null) c.trial = 7;
    c.includes = (c.includes || []).filter(function (x) { return !/lifetime/i.test(x); });
    if (!LAYOUTS[d.layout]) d.layout = 'bold';
    if (typeof d.consult !== 'boolean') d.consult = true;
    if (!Array.isArray(d.sections)) d.sections = ['program', 'consult', 'about'];
    if (!d.inperson) d.inperson = { on: false, area: '', single: 75, monthly: 260, length: 60 };
    return d;
  }
  function read(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  window.DocoTrainers = {
    KEY: KEY, PRODUCTS: PRODUCTS, THEMES: THEMES, SPECIALTIES: SPECIALTIES, SAMPLES: SAMPLES, LAYOUTS: LAYOUTS, SECTIONS: SECTIONS,
    clone: clone, upgrade: upgrade,
    api: function (path, body, method) {
      return fetch('/api/trainers' + path, { method: method || (body ? 'POST' : 'GET'), credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) { var e = new Error(d.error || 'Something went wrong. Please try again.'); e.status = r.status; throw e; } return d; }); }, function () { throw new Error('No connection. Check your internet and try again.'); });
    },
    isoDay: function (dt) { return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0'); },
    esc: function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); },
    money: function (n) { n = Number(n) || 0; return '$' + (n % 1 ? n.toFixed(2) : n.toLocaleString('en-US')); },
    theme: function (p) { return THEMES[p.theme] ? p.theme : 'black'; },
    photo: function (p) { return /^(assets\/|data:image\/|\/api\/(admin\/)?trainers\/photo\/)/.test(p || '') ? p : ''; },
    initials: function (n) { return (n || 'You').trim().split(/\s+/).map(function (w) { return w[0]; }).slice(0, 2).join('').toUpperCase(); },
    slugify: function (n) { return (n || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'your-name'; },
    draft: function () { var d = read(KEY, null); return d && d.course ? upgrade(d) : clone(BLANK); },
    blank: function () { return clone(BLANK); },
    save: function (d) { return write(KEY, d); },
    get: function (slug) { return SAMPLES[slug] ? clone(SAMPLES[slug]) : this.draft(); },
    lessons: function (c) { return c.modules.reduce(function (a, m) { return a.concat(m.lessons); }, []); },
    minutes: function (c) { return this.lessons(c).reduce(function (a, l) { return a + (Number(l.m) || 0); }, 0); },
    accessLabel: function (c) { return this.money(c.price) + '/mo'; },
    trialLabel: function (c) { return Number(c.trial) > 0 ? c.trial + ' days free, then ' + this.money(c.price) + ' a month' : this.money(c.price) + ' a month'; },
    layout: function (p) { return LAYOUTS[p.layout] ? p.layout : 'bold'; },
    // Sections in the trainer's order; the consult block only shows when they offer one.
    order: function (p) { var o = (p.sections || []).filter(function (k) { return SECTIONS[k] && (k !== 'consult' || p.consult) && (k !== 'inperson' || (p.inperson && p.inperson.on)); }); return o.length ? o : ['program', 'about']; },
    unlocked: function (slug) { return !!read(UNLOCK, {})[slug]; },
    setUnlocked: function (slug, v) { var u = read(UNLOCK, {}); if (v) u[slug] = 1; else delete u[slug]; write(UNLOCK, u); },
    done: function (slug) { return read(DONE, {})[slug] || []; },
    setDone: function (slug, list) { var d = read(DONE, {}); d[slug] = list; write(DONE, d); }
  };
}());
